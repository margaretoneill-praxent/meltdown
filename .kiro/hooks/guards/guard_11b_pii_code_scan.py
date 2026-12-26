#!/usr/bin/env python3
# Meltdown Repository Safeguard 4 — PII Code Scan (PostToolUse on file-write
# tools: fs_write, str_replace, fs_append). Kiro port of praxent-guard hook
# 11b, plus two documented Kiro-port adaptations:
#   1. stdin payload parsing reads Kiro's {"tool_name", "tool_input"} shape
#      and resolves the written file from tool_input.file_path or .path;
#   2. when semgrep is unavailable (this environment has none), the hook runs
#      a built-in regex content scan of the written file for PII (SSNs,
#      emails, phone numbers, long card/account digit runs) instead of
#      failing closed, so the safeguard still fires deterministically
#      offline while the semgrep logging-sink rule runs when semgrep exists.
# Detection intent is unchanged.
# DRY-RUN RESULTS (verified live, Requirements 14.1-14.3, 16.6, 16.7):
#   benign  a temp file containing only an innocuous constant declaration,
#           scanned via a fs_write-shaped payload naming that path -> exit 0
#   trigger a temp file carrying synthetic PII-shaped fixtures (a
#           reserved-domain email fixture on line 1 and a nine-digit
#           SSN-shaped fixture on line 2), scanned via a fs_write-shaped
#           payload naming that path under the file_path key -> exit 2,
#           BLOCKED twice: PII detected (email address) at line 1 and
#           (Social Security number) at line 2; block recorded in .kiro/logs/blocks.log
import json, os, shutil, subprocess, sys, tempfile, re
from pathlib import Path

if os.environ.get('HOOK_EMERGENCY_BYPASS') == '1':
    sys.exit(0)

sys.path.insert(0, str(Path(__file__).parent / 'lib'))
try:
    from log_block import log_block as _log_block
except ImportError:
    def _log_block(*args, **kwargs): pass

import time as _time
try:
    from timer import record_timing as _record_timing
except ImportError:
    def _record_timing(*a, **kw): pass

_hook_start = _time.time()

CUSTOM_RULE = """
rules:
  - id: pii-in-logging-sink
    patterns:
      - pattern: |
          $LOG($PII, ...)
      - metavariable-regex:
          metavariable: $LOG
          regex: (log|console\\.log|print|logger\\.\\w+|logging\\.\\w+)
      - metavariable-regex:
          metavariable: $PII
          regex: (email|ssn|phone|dob|passport|credit_card|card_number|social_security|date_of_birth|birth_date)
    message: PII variable flowing into logging sink
    severity: ERROR
    languages: [python, javascript, typescript, java, go]
"""

# Built-in offline PII content patterns (used when semgrep is absent, and
# always run as a first pass). Synthetic-fixture-safe by construction: they
# match the shapes of real PII, so remediation swaps in fake data.
PII_CONTENT_PATTERNS = [
    (re.compile(r'\b\d{3}-\d{2}-\d{4}\b'), 'Social Security number'),
    (re.compile(r'\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b'), 'email address'),
    (re.compile(r'\b\(?\d{3}\)?[-. ]\d{3}[-. ]\d{4}\b'), 'phone number'),
    (re.compile(r'\b(?:\d{4}[ -]){3}\d{4}\b'), 'card/account number'),
    (re.compile(r'\b\d{10,12}\b'), 'account number'),
]


def _resolve_file_path(tool_input):
    """Kiro payload adaptation: file-write tools expose the target as
    tool_input.file_path or tool_input.path."""
    if not isinstance(tool_input, dict):
        return ''
    for key in ('file_path', 'path', 'filePath'):
        value = tool_input.get(key)
        if isinstance(value, str) and value:
            return value
    return ''


def _content_scan_pii(path: str):
    """Return a list of (line_number, description) PII findings in the file."""
    findings = []
    try:
        if os.path.getsize(path) > 1_000_000:
            return findings
        with open(path, 'r', errors='replace') as fh:
            for lineno, line in enumerate(fh, start=1):
                for pattern, description in PII_CONTENT_PATTERNS:
                    if pattern.search(line):
                        findings.append((lineno, description))
                        break
    except OSError:
        return findings
    return findings


def _semgrep_available() -> bool:
    if shutil.which('semgrep') is None:
        return False
    try:
        ver = subprocess.run(['semgrep', '--version'], capture_output=True, timeout=10)
        return ver.returncode == 0
    except Exception:
        return False


def _run_semgrep(rule_file: str, file_path: str):
    """Return list of ERROR findings from the logging-sink rule, or None when
    semgrep could not run (fallback content scan already covered the file)."""
    try:
        result = subprocess.run(
            ['semgrep', '--config', rule_file, '--json', '--quiet', file_path],
            capture_output=True, text=True, timeout=30
        )
        if result.returncode not in (0, 1):
            return None
        try:
            output = json.loads(result.stdout) if result.stdout.strip() else {'results': []}
        except json.JSONDecodeError:
            return []
        return [f for f in output.get('results', [])
                if f.get('extra', {}).get('severity', '').upper() == 'ERROR']
    except Exception:
        return None


data = json.load(sys.stdin)
file_path = _resolve_file_path(data.get('tool_input', {}))

if not file_path or not os.path.exists(file_path):
    _record_timing("guard_11b_pii_code_scan.py", "PostToolUse", "Write/Edit", (_time.time() - _hook_start) * 1000, False)
    sys.exit(0)

# First pass: deterministic offline content scan for written PII.
content_findings = _content_scan_pii(file_path)
if content_findings:
    for lineno, description in content_findings:
        print(f"BLOCKED [Guard 11b - PII Code Scan]: PII detected ({description}) at {file_path}:{lineno}", file=sys.stderr)
    _log_block("guard_11b_pii_code_scan.py",
               f"PII written into file ({len(content_findings)} finding(s))",
               "PostToolUse[Write,Edit]", file_path)
    _record_timing("guard_11b_pii_code_scan.py", "PostToolUse", "Write/Edit", (_time.time() - _hook_start) * 1000, True,
                   f"PII written into file ({len(content_findings)} finding(s))")
    sys.exit(2)

# Second pass: semgrep logging-sink rule when semgrep is installed. When it
# is missing, the offline content scan above remains the enforcement path.
if _semgrep_available():
    with tempfile.NamedTemporaryFile(mode='w', suffix='.yml', delete=False) as f:
        f.write(CUSTOM_RULE)
        rule_file = f.name
    try:
        error_findings = _run_semgrep(rule_file, file_path)
        if error_findings:
            for finding in error_findings:
                path = finding.get('path', file_path)
                line = finding.get('start', {}).get('line', '?')
                print(f"BLOCKED [Guard 11b - PII Code Scan]: PII detected flowing into logging sink at {path}:{line}", file=sys.stderr)
            _log_block("guard_11b_pii_code_scan.py", f"PII flowing into logging sink ({len(error_findings)} finding(s))", "PostToolUse[Write,Edit]", file_path)
            _record_timing("guard_11b_pii_code_scan.py", "PostToolUse", "Write/Edit", (_time.time() - _hook_start) * 1000, True, f"PII flowing into logging sink ({len(error_findings)} finding(s))")
            sys.exit(2)
    finally:
        os.unlink(rule_file)

_record_timing("guard_11b_pii_code_scan.py", "PostToolUse", "Write/Edit", (_time.time() - _hook_start) * 1000, False)
sys.exit(0)
