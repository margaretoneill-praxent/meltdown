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
import json, os, shutil, subprocess, sys, tempfile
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

# Dependency check — fail closed
if shutil.which('semgrep') is None:
    _log_block("11b_pii_code_scan.py", "semgrep not installed", "PostToolUse[Write,Edit]", "semgrep missing from PATH")
    print("BLOCKED: semgrep not installed. Run: pip install semgrep", file=sys.stderr)
    _record_timing("11b_pii_code_scan.py", "PostToolUse", "Write/Edit", (_time.time() - _hook_start) * 1000, True, "semgrep not installed")
    sys.exit(2)

# Verify semgrep binary is functional (guards against broken/stub binaries)
_ver = subprocess.run(['semgrep', '--version'], capture_output=True, timeout=10)
if _ver.returncode != 0:
    _log_block("11b_pii_code_scan.py", "semgrep not functional", "PostToolUse[Write,Edit]", f"semgrep --version exit={_ver.returncode}")
    print("BLOCKED [Hook 11b - PII Code Scan]: semgrep is not functional — failing closed",
          file=sys.stderr)
    _record_timing("11b_pii_code_scan.py", "PostToolUse", "Write/Edit", (_time.time() - _hook_start) * 1000, True, "semgrep not functional")
    sys.exit(2)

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

data = json.load(sys.stdin)
file_path = data.get('tool_input', {}).get('file_path', '')

if not file_path or not os.path.exists(file_path):
    _record_timing("11b_pii_code_scan.py", "PostToolUse", "Write/Edit", (_time.time() - _hook_start) * 1000, False)
    sys.exit(0)

# Write custom rule to temp file
with tempfile.NamedTemporaryFile(mode='w', suffix='.yml', delete=False) as f:
    f.write(CUSTOM_RULE)
    rule_file = f.name

try:
    result = subprocess.run(
        ['semgrep', '--config', rule_file, '--json', '--quiet', file_path],
        capture_output=True, text=True, timeout=30
    )

    if result.returncode not in (0, 1):  # semgrep returns 1 on findings
        # Any other exit code means semgrep failed to run — fail closed.
        _log_block("11b_pii_code_scan.py", f"semgrep exited with code {result.returncode}", "PostToolUse[Write,Edit]", file_path)
        print(f"BLOCKED [Hook 11b - PII Code Scan]: semgrep exited with code "
              f"{result.returncode} — failing closed", file=sys.stderr)
        _record_timing("11b_pii_code_scan.py", "PostToolUse", "Write/Edit", (_time.time() - _hook_start) * 1000, True, f"semgrep exited with code {result.returncode}")
        sys.exit(2)

    try:
        output = json.loads(result.stdout) if result.stdout.strip() else {'results': []}
    except json.JSONDecodeError:
        sys.exit(0)

    findings = output.get('results', [])
    error_findings = [f for f in findings if f.get('extra', {}).get('severity', '').upper() == 'ERROR']

    if error_findings:
        for finding in error_findings:
            path = finding.get('path', file_path)
            line = finding.get('start', {}).get('line', '?')
            print(f"BLOCKED [Hook 11b - PII Code Scan]: PII detected flowing into logging sink at {path}:{line}", file=sys.stderr)
        _log_block("11b_pii_code_scan.py", f"PII flowing into logging sink ({len(error_findings)} finding(s))", "PostToolUse[Write,Edit]", file_path)
        _record_timing("11b_pii_code_scan.py", "PostToolUse", "Write/Edit", (_time.time() - _hook_start) * 1000, True, f"PII flowing into logging sink ({len(error_findings)} finding(s))")
        sys.exit(2)

    _record_timing("11b_pii_code_scan.py", "PostToolUse", "Write/Edit", (_time.time() - _hook_start) * 1000, False)
    sys.exit(0)

finally:
    os.unlink(rule_file)
