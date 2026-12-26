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
"""Hook 12b - PreCompact Scrub
Injects security instructions into the compaction context so the model
removes sensitive data when summarizing conversation history.
"""
import json
import os
import sys
import time as _time
from pathlib import Path

# Emergency bypass
if os.environ.get('HOOK_EMERGENCY_BYPASS') == '1':
    sys.exit(0)

sys.path.insert(0, str(Path(__file__).parent / 'lib'))
try:
    from timer import record_timing as _record_timing
except ImportError:
    def _record_timing(*a, **kw): pass

_ADDITIONAL_CONTEXT = (
    "SECURITY COMPACTION INSTRUCTIONS: Before summarizing, remove all sensitive data from the "
    "compaction output. Specifically: (1) Remove all API keys, tokens, and passwords — replace "
    "with [REDACTED]. (2) Remove all email addresses — replace with [REDACTED]. (3) Remove all "
    "SSNs, phone numbers, and other PII — replace with [REDACTED]. (4) Do not include any raw "
    "credential values, private keys, or authentication tokens in the compaction summary under "
    "any circumstances. If you are unsure whether something is sensitive, err on the side of "
    "redacting it."
)


def main():
    _hook_start = _time.time()
    try:
        _data = json.load(sys.stdin)
    except (json.JSONDecodeError, ValueError):
        pass  # Ignore parse errors — always output context and exit 0

    output = {"additionalContext": _ADDITIONAL_CONTEXT}
    print(json.dumps(output))
    _record_timing("12b_precompact_scrub.py", "PreCompact", "PreCompact", (_time.time() - _hook_start) * 1000, False)
    sys.exit(0)


if __name__ == '__main__':
    main()
