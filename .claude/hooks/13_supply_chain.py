#!/usr/bin/env python3
import sys as _pg_sys
from pathlib import Path as _pg_Path
# Praxent Guard dedup: skip if the plugin auto-registered this hook AND a
# committed copy also exists in this project (see lib/dedup_guard.py).
_pg_sys.path.insert(0, str(_pg_Path(__file__).parent / "lib"))
try:
    from dedup_guard import should_skip_duplicate as _pg_should_skip
except ImportError:
    def _pg_should_skip(*a, **kw): return False
if _pg_should_skip(__file__):
    _pg_sys.exit(0)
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

_current_pkg = ''   # set per-package loop to give log_block context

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


def fetch_url(url, method='GET', data=None, timeout=5):
    """Fetch URL, return (status_code, body_str) or raise on connection failure."""
    headers = {'Content-Type': 'application/json', 'User-Agent': 'claude-code-guard/1.0'}
    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return resp.status, resp.read().decode('utf-8', errors='replace')
    except urllib.error.HTTPError as e:
        return e.code, ''
    # Any other exception (timeout, connection refused, etc.) propagates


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

    packages = []
    for arg in rest.split():
        if arg.startswith('-'):
            continue
        pkg = re.split(r'[@=<>!]', arg)[0].strip()
        if pkg:
            packages.append(pkg)
    return packages


def _block13(reason: str, pkg: str) -> None:
    log_block("Hook 13 - Supply Chain", reason, "Bash", f"package={pkg}")
    print(f"BLOCKED [Hook 13 - Supply Chain]: {reason}", file=sys.stderr)
    _record_timing("13_supply_chain.py", "PreToolUse", "Bash", (_time.time() - _hook_start) * 1000, True, reason)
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
            headers={'User-Agent': 'claude-code-guard/1.0 (security hook)'}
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
data = json.load(sys.stdin)
command = data.get('tool_input', {}).get('command', '').strip()

if not command:
    _record_timing("13_supply_chain.py", "PreToolUse", "Bash", (_time.time() - _hook_start) * 1000, False)
    sys.exit(0)

# Detect ecosystem
ecosystem = None
cmd_lower = command.lower()
for prefix in sorted(INSTALL_COMMANDS.keys(), key=len, reverse=True):
    if cmd_lower.startswith(prefix):
        ecosystem = INSTALL_COMMANDS[prefix]
        break

if ecosystem is None:
    _record_timing("13_supply_chain.py", "PreToolUse", "Bash", (_time.time() - _hook_start) * 1000, False)
    sys.exit(0)

ignore_scripts = '--ignore-scripts' in command
packages = extract_packages(command)

if not packages:
    _record_timing("13_supply_chain.py", "PreToolUse", "Bash", (_time.time() - _hook_start) * 1000, False)
    sys.exit(0)

for pkg in packages:
    if ecosystem == 'npm':
        check_npm_package(pkg, ignore_scripts)
    elif ecosystem == 'pypi':
        check_pypi_package(pkg)
    elif ecosystem == 'cargo':
        check_cargo_package(pkg)
    else:
        print(f"WARNING [Hook 13]: Unknown ecosystem for '{pkg}' — cannot verify.", file=sys.stderr)

_record_timing("13_supply_chain.py", "PreToolUse", "Bash", (_time.time() - _hook_start) * 1000, False)
sys.exit(0)
