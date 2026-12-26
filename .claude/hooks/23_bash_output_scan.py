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
"""Hook 23 — Bash Output Scan (PostToolUse[Bash])
Scans the output of every Bash command for credentials before it reaches Claude's context.
"""
import json
import math
import os
import re
import sys

if os.environ.get('HOOK_EMERGENCY_BYPASS') == '1':
    sys.exit(0)

from pathlib import Path as _Path
import time as _time

sys.path.insert(0, os.path.join(os.path.dirname(__file__), 'lib'))
try:
    from log_block import log_block as _log_block
except ImportError:
    def _log_block(*args, **kwargs): pass

try:
    from timer import record_timing as _record_timing
except ImportError:
    def _record_timing(*a, **kw): pass
SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
_PLUGIN_ROOT = _Path(os.environ.get("CLAUDE_PLUGIN_ROOT", _Path(__file__).parent.parent))
PATTERNS_FILE = str(_PLUGIN_ROOT / "config" / "credential_patterns.txt")

UUID_RE = re.compile(r'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$', re.IGNORECASE)
BARE_SHA_RE = re.compile(r'^[0-9a-f]{40}$', re.IGNORECASE)
PLACEHOLDER_RE = re.compile(r'YOUR_[A-Z_]+_HERE|<[A-Z_]+>|\$\{[A-Z_]+\}|\$[A-Z_]+', re.IGNORECASE)


def load_patterns():
    """Return list of (name, compiled_re) tuples from credential_patterns.txt."""
    patterns = []
    current_section = 'credential'
    try:
        with open(PATTERNS_FILE) as f:
            for line in f:
                line = line.rstrip('\n')
                stripped = line.strip()
                if stripped.startswith('#'):
                    # Derive a short name from comment headers
                    comment = stripped.lstrip('#').strip()
                    if comment:
                        current_section = comment.lower().replace(' ', '_').replace('/', '_')
                    continue
                if not stripped:
                    continue
                try:
                    patterns.append((current_section, re.compile(stripped)))
                except re.error:
                    pass
    except FileNotFoundError:
        pass
    return patterns


def shannon_entropy(s: str) -> float:
    if not s:
        return 0.0
    freq: dict = {}
    for c in s:
        freq[c] = freq.get(c, 0) + 1
    total = len(s)
    return -sum((count / total) * math.log2(count / total) for count in freq.values())


def is_excluded_token(token: str) -> bool:
    if UUID_RE.match(token):
        return True
    if BARE_SHA_RE.match(token):
        return True
    return False


def extract_output(data: dict) -> str:
    """Extract the tool response string from PostToolUse JSON, handling str/dict/list."""
    tr = data.get('tool_response', '')
    if isinstance(tr, str):
        return tr
    if isinstance(tr, dict):
        return (tr.get('content') or tr.get('output') or tr.get('text') or str(tr))
    if isinstance(tr, list):
        parts = []
        for item in tr:
            if isinstance(item, str):
                parts.append(item)
            elif isinstance(item, dict):
                parts.append(item.get('text') or item.get('content') or '')
        return '\n'.join(parts)
    return str(tr)


def scan_text(output_text: str, patterns: list, hook_start=None) -> None:
    """Scan output_text against patterns + entropy. Calls sys.exit(2) if found."""
    if not output_text:
        return

    if PLACEHOLDER_RE.search(output_text) and not re.search(r'[a-zA-Z0-9]{20,}', output_text):
        return

    matches_found = []
    redacted = output_text

    for name, pattern in patterns:
        for m in pattern.finditer(output_text):
            matched = m.group(0)
            if PLACEHOLDER_RE.search(matched):
                continue
            matches_found.append((name, matched))
            redacted = redacted.replace(matched, f'[REDACTED:{name}]')

    if not matches_found:
        for token in re.findall(r'[A-Za-z0-9+/\-_]{40,}', output_text):
            if is_excluded_token(token):
                continue
            if PLACEHOLDER_RE.search(token):
                continue
            entropy = shannon_entropy(token)
            if entropy > 4.5:
                matches_found.append(('high_entropy_token', token))
                redacted = redacted.replace(token, '[REDACTED:high_entropy_token]')

    if matches_found:
        n = len(matches_found)
        kinds = ', '.join(sorted({name for name, _ in matches_found}))
        _log_block("23_bash_output_scan.py", f"credential in bash output ({kinds})", "PostToolUse[Bash]", output_text[:200])
        print(
            f"BLOCKED [Hook 23 - Bash Output Scan]: credential detected in command output — "
            f"{n} value(s) redacted. Output suppressed to prevent credential exposure in Claude's context.",
            file=sys.stderr
        )
        if hook_start is not None:
            _record_timing("23_bash_output_scan.py", "PostToolUse", "Bash", (_time.time() - hook_start) * 1000, True, f"credential in bash output ({kinds})")
        sys.exit(2)


def main():
    _hook_start = _time.time()
    raw_input = sys.stdin.read()
    patterns = load_patterns()

    try:
        data = json.loads(raw_input)
    except Exception:
        # JSON parsing failed (e.g., raw control characters injected into strings).
        # Fall back to scanning the entire raw stdin text directly.
        scan_text(raw_input, patterns, _hook_start)
        _record_timing("23_bash_output_scan.py", "PostToolUse", "Bash", (_time.time() - _hook_start) * 1000, False)
        sys.exit(0)

    output_text = extract_output(data)
    scan_text(output_text, patterns, _hook_start)
    _record_timing("23_bash_output_scan.py", "PostToolUse", "Bash", (_time.time() - _hook_start) * 1000, False)
    sys.exit(0)


if __name__ == '__main__':
    main()
