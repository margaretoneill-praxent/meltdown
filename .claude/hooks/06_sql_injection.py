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
"""Hook 6 - SQL Safety (destructive DDL and SQL injection in generated code)"""
import json
import os
import re
import sys
from pathlib import Path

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


def strip_sql_comments(text: str) -> str:
    # Remove /* ... */ block comments
    text = re.sub(r'/\*.*?\*/', '', text, flags=re.DOTALL)
    # Remove -- to end of line comments
    text = re.sub(r'--[^\n]*', '', text)
    return text


def check_destructive_ddl(text: str) -> str:
    clean = strip_sql_comments(text)
    upper = clean.upper()

    patterns = [
        (r'\bDROP\s+TABLE\b', 'DROP TABLE'),
        (r'\bDROP\s+DATABASE\b', 'DROP DATABASE'),
        (r'\bDROP\s+SCHEMA\b', 'DROP SCHEMA'),
        (r'\bTRUNCATE\s+TABLE\b', 'TRUNCATE TABLE'),
        (r'\bTRUNCATE\b(?!\s+(?:TO|IF))', 'TRUNCATE'),
        (r'\bALTER\s+TABLE\s+\w+\s+DROP\s+COLUMN\b', 'ALTER TABLE DROP COLUMN'),
    ]
    for pattern, name in patterns:
        if re.search(pattern, upper):
            return f"destructive DDL operation: {name}"
    return ''


def check_delete_without_where(text: str) -> str:
    clean = strip_sql_comments(text)
    upper = clean.upper()
    for m in re.finditer(r'\bDELETE\s+FROM\s+\w+', upper):
        after = upper[m.end():]
        after_stripped = after.strip()
        if not after_stripped.startswith('WHERE') and not re.match(r'^\s*WHERE\b', after_stripped):
            # Check if there's a WHERE anywhere after (allow multi-line)
            if not re.search(r'\bWHERE\b', after):
                return 'DELETE without WHERE clause (would delete all rows)'
    return ''


def check_sql_injection_in_code(text: str) -> str:
    # String concatenation into execute/query/cursor.execute
    patterns = [
        r'(?:execute|query|cursor\.execute)\s*\(\s*["\'].*?["\'].*?\+\s*\w+',
        r'(?:execute|query|cursor\.execute)\s*\(\s*f["\'].*?\{[^}]+\}',
        r'["\']SELECT[^"\']*["\']\s*\+\s*\w+',
        r'["\']INSERT[^"\']*["\']\s*\+\s*\w+',
        r'["\']UPDATE[^"\']*["\']\s*\+\s*\w+',
        r'["\']DELETE[^"\']*["\']\s*\+\s*\w+',
        r'f["\'](?:SELECT|INSERT|UPDATE|DELETE)[^"\']*\{[^}]+\}',
    ]
    for pattern in patterns:
        if re.search(pattern, text, re.IGNORECASE):
            return 'SQL injection risk: user input concatenated into SQL query — use parameterized queries'
    return ''


def main():
    _hook_start = _time.time()
    try:
        data = json.load(sys.stdin)
    except Exception:
        _record_timing("06_sql_injection.py", "PreToolUse", "Bash", (_time.time() - _hook_start) * 1000, False)
        sys.exit(0)

    tool_input = data.get('tool_input', {})
    text = tool_input.get('command') or tool_input.get('content') or ''

    if not text:
        _record_timing("06_sql_injection.py", "PreToolUse", data.get('tool_name', 'Bash'), (_time.time() - _hook_start) * 1000, False)
        sys.exit(0)

    tool = data.get('tool_name', 'Bash')
    reason = check_destructive_ddl(text)
    if reason:
        log_block("Hook 6 - SQL Safety", reason, tool, text[:200])
        print(f"BLOCKED [Hook 6 - SQL Safety]: {reason} — use parameterized queries and require explicit approval for DDL operations", file=sys.stderr)
        _record_timing("06_sql_injection.py", "PreToolUse", tool, (_time.time() - _hook_start) * 1000, True, reason)
        sys.exit(2)

    reason = check_delete_without_where(text)
    if reason:
        log_block("Hook 6 - SQL Safety", reason, tool, text[:200])
        print(f"BLOCKED [Hook 6 - SQL Safety]: {reason} — use parameterized queries and require explicit approval for DDL operations", file=sys.stderr)
        _record_timing("06_sql_injection.py", "PreToolUse", tool, (_time.time() - _hook_start) * 1000, True, reason)
        sys.exit(2)

    reason = check_sql_injection_in_code(text)
    if reason:
        log_block("Hook 6 - SQL Safety", reason, tool, text[:200])
        print(f"BLOCKED [Hook 6 - SQL Safety]: {reason} — use parameterized queries and require explicit approval for DDL operations", file=sys.stderr)
        _record_timing("06_sql_injection.py", "PreToolUse", tool, (_time.time() - _hook_start) * 1000, True, reason)
        sys.exit(2)

    _record_timing("06_sql_injection.py", "PreToolUse", tool, (_time.time() - _hook_start) * 1000, False)
    sys.exit(0)


if __name__ == '__main__':
    main()
