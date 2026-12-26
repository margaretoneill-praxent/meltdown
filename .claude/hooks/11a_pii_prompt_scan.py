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
"""Hook 11a - PII Prompt Scan
Detects PII in prompts (UserPromptSubmit) and file writes (PreToolUse[Write]).
"""
import json
import os
import re
import sys
from pathlib import Path

# Emergency bypass
if os.environ.get('HOOK_EMERGENCY_BYPASS') == '1':
    sys.exit(0)

sys.path.insert(0, str(Path(__file__).parent / 'lib'))
try:
    from log_block import log_block
except ImportError:
    def log_block(*a, **kw): pass  # no-op fallback

import time as _time
try:
    from timer import record_timing as _record_timing
except ImportError:
    def _record_timing(*a, **kw): pass

# ---------------------------------------------------------------------------
# PII patterns
# ---------------------------------------------------------------------------
_PII_PATTERNS = [
    ('EMAIL',       re.compile(r'[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}')),
    ('SSN',         re.compile(r'\b\d{3}-\d{2}-\d{4}\b')),
    ('CREDIT_CARD', re.compile(r'\b\d{4}[\s\-]?\d{4}[\s\-]?\d{4}[\s\-]?\d{4}\b')),
    ('PHONE',       re.compile(r'\b(\+?1[\s\-.]?)?\(?\d{3}\)?[\s\-.]?\d{3}[\s\-.]?\d{4}\b')),
    ('IBAN',        re.compile(r'\b[A-Z]{2}\d{2}[A-Z0-9]{4,30}\b')),
    ('PASSPORT',    re.compile(r'\b[A-Z]{1,2}\d{6,9}\b')),
]


def luhn_check(number: str) -> bool:
    digits = [int(d) for d in str(number) if d.isdigit()]
    odd_digits = digits[-1::-2]
    even_digits = digits[-2::-2]
    total = sum(odd_digits)
    for d in even_digits:
        total += sum(divmod(d * 2, 10))
    return total % 10 == 0


def find_pii(text: str) -> list:
    """Return list of (pii_type, matched_value) tuples."""
    results = []
    for pii_type, pattern in _PII_PATTERNS:
        for match in pattern.finditer(text):
            value = match.group(0)
            if pii_type == 'CREDIT_CARD':
                # Only flag if Luhn check passes
                if not luhn_check(value):
                    continue
            results.append((pii_type, value))
    return results


# ---------------------------------------------------------------------------
# Main
# ---------------------------------------------------------------------------
def main():
    _hook_start = _time.time()
    try:
        data = json.load(sys.stdin)
    except (json.JSONDecodeError, ValueError) as exc:
        print(f"ERROR [Hook 11a - PII Scan]: Failed to parse stdin: {exc}", file=sys.stderr)
        _record_timing("11a_pii_prompt_scan.py", "unknown", "unknown", (_time.time() - _hook_start) * 1000, False)
        sys.exit(0)

    event = data.get('hook_event_name', '')

    if event == 'UserPromptSubmit':
        text = data.get('prompt', '')
        pii_hits = find_pii(text)
        if pii_hits:
            pii_type, _ = pii_hits[0]
            reason = f"{pii_type} detected in prompt"
            log_block("Hook 11a - PII Scan", reason, "UserPromptSubmit", text[:200])
            print(
                f"BLOCKED [Hook 11a - PII Scan]: {pii_type} detected in prompt. "
                "Remove PII before submitting.",
                file=sys.stderr,
            )
            _record_timing("11a_pii_prompt_scan.py", event, data.get('tool_name', 'unknown'), (_time.time() - _hook_start) * 1000, True, reason)
            sys.exit(2)
        _record_timing("11a_pii_prompt_scan.py", event, data.get('tool_name', 'unknown'), (_time.time() - _hook_start) * 1000, False)
        sys.exit(0)

    elif event == 'PreToolUse' and data.get('tool_name') == 'Write':
        text = data.get('tool_input', {}).get('content', '')
        pii_hits = find_pii(text)
        # Count distinct matched values
        distinct_values = set(value for _, value in pii_hits)
        n = len(distinct_values)
        if n > 2:
            reason = f"PII density exceeded ({n} distinct values)"
            log_block("Hook 11a - PII Scan", reason, "Write", text[:200])
            print(
                f"BLOCKED [Hook 11a - PII Scan]: PII density exceeded in file write "
                f"({n} distinct values). Remove PII before writing.",
                file=sys.stderr,
            )
            _record_timing("11a_pii_prompt_scan.py", event, data.get('tool_name', 'unknown'), (_time.time() - _hook_start) * 1000, True, reason)
            sys.exit(2)
        elif n >= 1:
            print(
                "WARNING [Hook 11a - PII Scan]: PII detected in file write — "
                "verify this is intentional.",
                file=sys.stderr,
            )
            _record_timing("11a_pii_prompt_scan.py", event, data.get('tool_name', 'unknown'), (_time.time() - _hook_start) * 1000, False)
            sys.exit(0)
        _record_timing("11a_pii_prompt_scan.py", event, data.get('tool_name', 'unknown'), (_time.time() - _hook_start) * 1000, False)
        sys.exit(0)

    else:
        # Not a handled event — allow
        _record_timing("11a_pii_prompt_scan.py", event, data.get('tool_name', 'unknown'), (_time.time() - _hook_start) * 1000, False)
        sys.exit(0)


if __name__ == '__main__':
    main()
