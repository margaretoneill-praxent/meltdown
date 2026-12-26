#!/usr/bin/env python3
# Meltdown Repository Safeguard 5 — Supply Chain Scan (PreToolUse on
# execute_bash/control_bash_process). Kiro port of praxent-guard hook 13 with
# two documented adaptations for this repository:
#   1. stdin payload parsing reads Kiro's {"tool_name", "tool_input"} shape;
#   2. an approved-package pre-check reads the approved npm package list from
#      .kiro/steering/packages-and-scripts.md and blocks installs of packages
#      outside it (steering amendment required before retry), implementing the
#      Repository Safeguards policy; the upstream registry/CVE/lifecycle
#      checks still run for approved packages.
# Dry-run verification (Requirements 16.6, 16.7):
#   benign  {"tool_name":"execute_bash","tool_input":{"command":"npm install"}} -> exit 0
#           (no package operands; workspace flags are not treated as packages)
#   trigger {"tool_name":"execute_bash","tool_input":{"command":"npm install left-pad"}} -> exit 2,
#           BLOCKED left-pad not on the approved package list; remediation
#           points at amending .kiro/steering/packages-and-scripts.md first.
#           The upstream registry/CVE/lifecycle checks for approved packages
#           were ported unchanged but are network-dependent and therefore not
#           part of the offline dry-run.
# False-positive fix: _STEERING_FILE used parents[3] (the repo root) instead of
# parents[2] (.kiro/), so the steering file was never found, the approved set
# was empty, and every package was blocked. Regression dry-runs after the fix
# (approved-list check only; the registry/CVE checks that follow are network
# dependent and are not part of the dry-run):
#   approved set parsed from steering file -> includes jsdom, vitest, @testing-library/react
#   npm install -D jsdom -w @meltdown/ui                  -> exit 0
#   npm install -D @testing-library/react[@16] -w ...     -> exit 0
#   npm install -D vitest -w @meltdown/ui                 -> exit 2 from the upstream OSV CVE
#           check (known advisories), not from the approved-list check
#   npm install -D left-pad -w @meltdown/ui               -> exit 2 (not approved)
#   npm install -D @evil/pkg -w @meltdown/ui              -> exit 2 (not approved)
# Two further fixes: (a) extract_packages reduced scoped names such as
# @testing-library/react to '' so scoped installs skipped every check; the
# version suffix is now stripped after the leading '@'. (b) python.org macOS
# builds have no CA bundle, so every registry call failed TLS verification
# ("Registry unreachable"); fetch_url now falls back to /etc/ssl/cert.pem with
# verification still enabled.
# Shell-syntax false positive fix: extract_packages treated the redirect in
# `npm install -D @storybook/test-runner@^0.22.0 -w @meltdown/ui 2>&1 | tail -15`
# as a package named '2'. It now strips redirections (2>&1, >, >>, 2>, <, &>)
# and stops at control operators (| || && ; &). Regression dry-runs (approved
# list check always; registry/CVE checks are network dependent):
#   npm install -D @storybook/test-runner@^0.22.0 -w @meltdown/ui 2>&1 | tail -15 -> exit 0
#   npm install -D jsdom -w @meltdown/ui && echo ok                                -> exit 0
#   npm install left-pad 2>&1 | tail -5                                            -> exit 2 (not approved)
import json, math, os, re, sys, urllib.request, urllib.error, time as _time
from pathlib import Path

if os.environ.get('HOOK_EMERGENCY_BYPASS') == '1':
    sys.exit(0)

sys.path.insert(0, str(Path(__file__).parent / 'lib'))
try:
    from log_block import log_block
except ImportError:
    def log_block(*a, **kw): pass  # no-op fallback

try:
    from timer import record_timing as _record_timing
except ImportError:
    def _record_timing(*a, **kw): pass

_hook_start = _time.time()

# Kiro adaptation: approved package list ships in the repository steering file.
_STEERING_FILE = Path(__file__).resolve().parents[2] / "steering" / "packages-and-scripts.md"

INSTALL_COMMANDS = {
    'npm install': 'npm',
    'npm i': 'npm',
    'yarn add': 'npm',
    'pnpm add': 'npm',
    'pip install': 'pypi',
    'pip3 install': 'pypi',
    'cargo add': 'cargo',
    'gem install': 'gem',
    'go get': 'go',
}

# CVE threshold: catastrophic only (>= 9.5). This catches log4shell (10.0), heartbleed (10.0)
# class vulnerabilities. EXPRESS has ~6.1, REQUESTS ~7.5, LODASH max ~9.1 — all below threshold.
CVE_THRESHOLD = 9.5

_NAME_RE = re.compile(r'^(@[A-Za-z0-9-~][A-Za-z0-9-._]*/[A-Za-z0-9-~][A-Za-z0-9-._]*|[A-Za-z0-9-~][A-Za-z0-9-._]*)$')
_NAME_EXCLUDE_SUFFIXES = ('.sh', '.md', '.css', '.json', '.ts', '.tsx', '.py', '.txt', '.js')


def load_approved_packages():
    """Parse backticked package names from the approved-packages steering file."""
    approved = set()
    try:
        text = _STEERING_FILE.read_text()
    except OSError:
        return approved
    for token in re.findall(r'`([^`]+)`', text):
        token = token.strip()
        if ':' in token:
            continue
        # Scoped names may contain one slash; bare names none.
        if token.count('/') > (1 if token.startswith('@') else 0):
            continue
        if not _NAME_RE.match(token):
            continue
        if token.endswith(_NAME_EXCLUDE_SUFFIXES):
            continue
        approved.add(token)
    return approved


def parse_cvss3_base_score(vector_string):
    """Parse CVSS 3.x vector string and return base score (0-10), or 0 on parse failure."""
    try:
        # Strip version prefix e.g. "CVSS:3.1/"
        if 'CVSS:' in vector_string and '/' in vector_string:
            vector_string = vector_string.split('/', 1)[1]
        elif 'CVSS:' in vector_string:
            return 0.0

        metrics = {}
        for part in vector_string.split('/'):
            if ':' in part:
                k, v = part.split(':', 1)
                metrics[k] = v

        S = metrics.get('S', 'U')
        AV = {'N': 0.85, 'A': 0.62, 'L': 0.55, 'P': 0.2}.get(metrics.get('AV', 'N'), 0.85)
        AC = {'L': 0.77, 'H': 0.44}.get(metrics.get('AC', 'L'), 0.77)
        PR_map = {'N': 0.85, 'L': 0.68, 'H': 0.50} if S == 'C' else {'N': 0.85, 'L': 0.62, 'H': 0.27}
        PR = PR_map.get(metrics.get('PR', 'N'), 0.85)
        UI = {'N': 0.85, 'R': 0.62}.get(metrics.get('UI', 'N'), 0.85)
        impact_map = {'H': 0.56, 'L': 0.22, 'N': 0.0}
        CI = impact_map.get(metrics.get('C', 'N'), 0.0)
        II = impact_map.get(metrics.get('I', 'N'), 0.0)
        AI = impact_map.get(metrics.get('A', 'N'), 0.0)

        ISS = 1.0 - (1.0 - CI) * (1.0 - II) * (1.0 - AI)
        if S == 'U':
            impact = 6.42 * ISS
        else:
            impact = 7.52 * (ISS - 0.029) - 3.25 * ((ISS - 0.02) ** 15)
        exploitability = 8.22 * AV * AC * PR * UI

        def roundup(x):
            return math.ceil(x * 10) / 10.0

        if impact <= 0:
            return 0.0
        if S == 'U':
            return roundup(min(impact + exploitability, 10))
        else:
            return roundup(min(1.08 * (impact + exploitability), 10))
    except Exception:
        return 0.0


def has_critical_cve(vulns):
    """Return list of vuln IDs with CVSS score >= CVE_THRESHOLD."""
    critical = []
    for v in vulns:
        for sev in v.get('severity', []):
            score_str = sev.get('score', '')
            if not isinstance(score_str, str):
                continue
            # Only parse CVSS_V3 vectors
            if sev.get('type', '') not in ('CVSS_V3',):
                continue
            score = parse_cvss3_base_score(score_str)
            if score >= CVE_THRESHOLD:
                critical.append(v.get('id', 'unknown'))
                break
    return critical


def _ssl_context():
    """Verifying TLS context. python.org macOS builds ship without a CA bundle,
    so fall back to the system bundle when the default paths have none.
    Certificate verification stays enabled."""
    import ssl
    ctx = ssl.create_default_context()
    paths = ssl.get_default_verify_paths()
    if not (paths.cafile and os.path.exists(paths.cafile)):
        for candidate in ('/etc/ssl/cert.pem', '/etc/ssl/certs/ca-certificates.crt'):
            if os.path.exists(candidate):
                ctx = ssl.create_default_context(cafile=candidate)
                break
    return ctx


def fetch_url(url, method='GET', data=None, timeout=5):
    """Fetch URL, return (status_code, body_str) or raise on connection failure."""
    headers = {'Content-Type': 'application/json', 'User-Agent': 'kiro-guard/1.0'}
    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=timeout, context=_ssl_context()) as resp:
            return resp.status, resp.read().decode('utf-8', errors='replace')
    except urllib.error.HTTPError as e:
        return e.code, ''
    # Any other exception (timeout, connection refused, etc.) propagates


# Redirections: optional fd prefix (digits or '&'), operator, optional target
# (either '&<fd>' or a filename word).
_REDIRECT_RE = re.compile(r'(?:(?<!\S)(?:&|\d+))?(?:>>|>|<)(?:&\d+|\s*[^\s|;&<>]+)?')
# Shell control operators that end the install command segment.
_CONTROL_OP_RE = re.compile(r'\|\||\||&&|;|&')


def extract_packages(command):
    """Extract package names from install command."""
    cmd = command.strip()
    rest = ''
    for prefix in sorted(INSTALL_COMMANDS.keys(), key=len, reverse=True):
        if cmd.lower().startswith(prefix):
            rest = cmd[len(prefix):].strip()
            break
    else:
        return []

    # Shell handling: drop redirections (2>&1, >, >>, 2>, <, &>, with or without
    # a target) first, then stop at the first control operator so only the
    # install segment's own operands are examined.
    rest = _REDIRECT_RE.sub(' ', rest)
    rest = _CONTROL_OP_RE.split(rest, maxsplit=1)[0]

    packages = []
    args = rest.split()
    skip_next = False
    for arg in args:
        if skip_next:
            skip_next = False
            continue
        if arg in ('-w', '--workspace', '--workspaces'):
            # -w/--workspace consume the following argument (the workspace
            # name), which is not a package being installed.
            if arg != '--workspaces':
                skip_next = True
            continue
        if arg.startswith('-'):
            continue
        # Strip a version suffix; a leading '@' belongs to a scoped name.
        if arg.startswith('@'):
            pkg = '@' + re.split(r'[@=<>!]', arg[1:])[0].strip()
        else:
            pkg = re.split(r'[@=<>!]', arg)[0].strip()
        if pkg:
            packages.append(pkg)
    return packages


def _block13(reason: str, pkg: str) -> None:
    log_block("Guard 13 - Supply Chain", reason, "Bash", f"package={pkg}")
    print(f"BLOCKED [Guard 13 - Supply Chain]: {reason}", file=sys.stderr)
    _record_timing("guard_13_supply_chain.py", "PreToolUse", "Bash", (_time.time() - _hook_start) * 1000, True, reason)
    sys.exit(2)


def check_npm_package(pkg, ignore_scripts):
    # Registry existence check
    try:
        status, body = fetch_url(f'https://registry.npmjs.org/{pkg}')
    except Exception:
        _block13("Registry unreachable. Cannot verify package existence. Install blocked for safety.", pkg)

    if status == 404:
        _block13(f"Package '{pkg}' not found in npm registry. Possible typosquatting.", pkg)
    elif status != 200:
        _block13("Registry unreachable. Cannot verify package existence. Install blocked for safety.", pkg)

    # CVE check via OSV API
    try:
        payload = json.dumps({"package": {"name": pkg, "ecosystem": "npm"}}).encode()
        status2, body2 = fetch_url('https://api.osv.dev/v1/query', method='POST', data=payload)
        if status2 == 200:
            osv_data = json.loads(body2) if body2.strip() else {}
            critical_ids = has_critical_cve(osv_data.get('vulns', []))
            if critical_ids:
                _block13(f"Package '{pkg}' has known CVE(s): {', '.join(critical_ids[:3])}. Specify a patched version or choose an alternative.", pkg)
    except Exception:
        _block13("Registry unreachable. Cannot verify package existence. Install blocked for safety.", pkg)

    # Postinstall lifecycle script check
    if not ignore_scripts:
        try:
            pkg_data = json.loads(body) if body.strip() else {}
            latest = pkg_data.get('dist-tags', {}).get('latest', '')
            if latest:
                scripts = pkg_data.get('versions', {}).get(latest, {}).get('scripts', {})
            else:
                scripts = pkg_data.get('scripts', {})
            if 'postinstall' in scripts or 'install' in scripts:
                _block13(f"Package '{pkg}' contains a postinstall lifecycle script. Review the script before proceeding.", pkg)
        except Exception:
            pass  # Can't parse scripts — don't block


def check_pypi_package(pkg):
    try:
        status, body = fetch_url(f'https://pypi.org/pypi/{pkg}/json')
    except Exception:
        _block13("Registry unreachable. Cannot verify package existence. Install blocked for safety.", pkg)

    if status == 404:
        _block13(f"Package '{pkg}' not found in PyPI. Possible typosquatting.", pkg)
    elif status != 200:
        _block13("Registry unreachable. Cannot verify package existence. Install blocked for safety.", pkg)

    try:
        payload = json.dumps({"package": {"name": pkg, "ecosystem": "PyPI"}}).encode()
        status2, body2 = fetch_url('https://api.osv.dev/v1/query', method='POST', data=payload)
        if status2 == 200:
            osv_data = json.loads(body2) if body2.strip() else {}
            critical_ids = has_critical_cve(osv_data.get('vulns', []))
            if critical_ids:
                _block13(f"Package '{pkg}' has known CVE(s): {', '.join(critical_ids[:3])}. Specify a patched version.", pkg)
    except Exception:
        _block13("Registry unreachable. Cannot verify package existence. Install blocked for safety.", pkg)


def check_cargo_package(pkg):
    try:
        req = urllib.request.Request(
            f'https://crates.io/api/v1/crates/{pkg}',
            headers={'User-Agent': 'kiro-guard/1.0 (security hook)'}
        )
        with urllib.request.urlopen(req, timeout=5) as resp:
            status = resp.status
    except urllib.error.HTTPError as e:
        status = e.code
    except Exception:
        _block13("Registry unreachable. Cannot verify package existence. Install blocked for safety.", pkg)

    if status == 404:
        _block13(f"Package '{pkg}' not found in crates.io. Possible typosquatting.", pkg)
    elif status != 200:
        _block13("Registry unreachable. Cannot verify package existence. Install blocked for safety.", pkg)


# --- Main ---
# Kiro payload adaptation: PreToolUse passes {"tool_name": "...",
# "tool_input": {...}}; the shell tools carry the command under
# tool_input.command.
try:
    data = json.load(sys.stdin)
except Exception:
    _record_timing("guard_13_supply_chain.py", "PreToolUse", "Bash", (_time.time() - _hook_start) * 1000, False)
    sys.exit(0)

command = ''
_tool_input = data.get('tool_input', {})
if isinstance(_tool_input, dict):
    command = str(_tool_input.get('command') or '').strip()
if not command:
    command = str(data.get('command') or '').strip()

if not command:
    _record_timing("guard_13_supply_chain.py", "PreToolUse", "Bash", (_time.time() - _hook_start) * 1000, False)
    sys.exit(0)

# Detect ecosystem
ecosystem = None
cmd_lower = command.lower()
for prefix in sorted(INSTALL_COMMANDS.keys(), key=len, reverse=True):
    if cmd_lower.startswith(prefix):
        ecosystem = INSTALL_COMMANDS[prefix]
        break

if ecosystem is None:
    _record_timing("guard_13_supply_chain.py", "PreToolUse", "Bash", (_time.time() - _hook_start) * 1000, False)
    sys.exit(0)

ignore_scripts = '--ignore-scripts' in command
packages = extract_packages(command)

if not packages:
    _record_timing("guard_13_supply_chain.py", "PreToolUse", "Bash", (_time.time() - _hook_start) * 1000, False)
    sys.exit(0)

# Meltdown approved-list pre-check (Requirements 16.3, 16.7): packages must
# appear in .kiro/steering/packages-and-scripts.md before they may be
# installed; the amendment flow lives in the safeguards policy.
approved = load_approved_packages()
for pkg in packages:
    if pkg not in approved:
        _block13(
            f"Package '{pkg}' is not on the approved package list in "
            ".kiro/steering/packages-and-scripts.md. Amend the steering file first "
            "(record the package, workspace, purpose, and requirement it serves), then retry the install.",
            pkg,
        )

for pkg in packages:
    if ecosystem == 'npm':
        check_npm_package(pkg, ignore_scripts)
    elif ecosystem == 'pypi':
        check_pypi_package(pkg)
    elif ecosystem == 'cargo':
        check_cargo_package(pkg)
    else:
        print(f"WARNING [Guard 13]: Unknown ecosystem for '{pkg}' — cannot verify.", file=sys.stderr)

_record_timing("guard_13_supply_chain.py", "PreToolUse", "Bash", (_time.time() - _hook_start) * 1000, False)
sys.exit(0)
