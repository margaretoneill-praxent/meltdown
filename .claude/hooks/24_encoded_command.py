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
"""Hook 24 — Encoded Command Detection (PreToolUse[Bash])
Decodes base64/hex blobs in commands before checking against destructive patterns.
"""
import base64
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

MAX_DECODE_BYTES = 4096

# Destructive patterns (same set as Hook 2, plus Hook 21 reverse shell patterns)
DESTRUCTIVE_PATTERNS = [
    re.compile(r'rm\s+-[a-zA-Z]*[rR][a-zA-Z]*[fF]', re.IGNORECASE),
    re.compile(r'rm\s+-[a-zA-Z]*[fF][a-zA-Z]*[rR]', re.IGNORECASE),
    re.compile(r'find\s+.*-delete', re.IGNORECASE),
    re.compile(r'(curl|wget)\s+.*\|\s*(ba)?sh', re.IGNORECASE),
    re.compile(r'chmod\s+(777|666|[oa][+=]w)', re.IGNORECASE),
    re.compile(r'\bsudo\s', re.IGNORECASE),
    re.compile(r'/dev/(tcp|udp)'),
    re.compile(r'\b(nc|ncat|netcat)\b.*(-e\s|-c\s|--exec)', re.IGNORECASE),
    re.compile(r'\bsocat\b.*(EXEC:|SYSTEM:|TCP:)', re.IGNORECASE),
    re.compile(r'\btelnet\b', re.IGNORECASE),
    re.compile(r'\bbash\s+-i\b', re.IGNORECASE),
]

SHELL_PIPE_RE = re.compile(r'\|\s*(bash|sh|python3?|perl|ruby|node)\b')
BASE64_BLOB_RE = re.compile(r'[A-Za-z0-9+/]{4,}={0,2}')
# Hex escape sequence: \xNN repeated
HEX_ESCAPE_RE = re.compile(r'((?:\\x[0-9a-fA-F]{2}){4,})')
# Long bare hex string (not a git SHA, i.e., not exactly 40 hex chars)
LONG_HEX_RE = re.compile(r'(?<![0-9a-fA-F])([0-9a-fA-F]{41,})(?![0-9a-fA-F])')

# Tokens that look like base64 but are known-safe keywords
_SKIP_TOKENS = frozenset({'base64', 'bash', 'echo', 'eval', 'exec', 'sh', 'python', 'python3',
                           'perl', 'ruby', 'node', 'openssl', 'decode'})


def check_decoded(decoded_str):
    """Return the matching pattern name, or None if clean."""
    for pat in DESTRUCTIVE_PATTERNS:
        if pat.search(decoded_str):
            return pat.pattern
    return None


_hook_start_24 = None  # set in main()


def block(reason: str, command: str = '') -> None:
    log_block("Hook 24 - Encoded Command", f"decoded content matches blocked pattern: {reason}", "Bash", command[:200])
    print(
        f"BLOCKED [Hook 24 - Encoded Command]: encoded destructive command detected. "
        f"Decoded content matches blocked pattern: {reason}",
        file=sys.stderr
    )
    if _hook_start_24 is not None:
        _record_timing("24_encoded_command.py", "PreToolUse", "Bash", (_time.time() - _hook_start_24) * 1000, True, reason)
    sys.exit(2)


def try_decode_base64(blob):
    """Attempt base64 decode; return decoded UTF-8 string or None on failure."""
    try:
        # Pad to multiple of 4 before decoding
        padded = blob + '=='
        decoded = base64.b64decode(padded, validate=False)[:MAX_DECODE_BYTES]
        return decoded.decode('utf-8', errors='ignore')
    except Exception:
        return None


def try_decode_hex_escape(hex_str):
    """Decode \\xNN\\xNN... sequences to string."""
    try:
        raw = bytes.fromhex(hex_str.replace('\\x', ''))[:MAX_DECODE_BYTES]
        return raw.decode('utf-8', errors='ignore')
    except Exception:
        return None


def main():
    global _hook_start_24
    _hook_start_24 = _time.time()
    try:
        data = json.load(sys.stdin)
    except Exception:
        _record_timing("24_encoded_command.py", "PreToolUse", "Bash", (_time.time() - _hook_start_24) * 1000, False)
        sys.exit(0)

    command = data.get('tool_input', {}).get('command', '')
    if not command:
        _record_timing("24_encoded_command.py", "PreToolUse", "Bash", (_time.time() - _hook_start_24) * 1000, False)
        sys.exit(0)

    # --- Direct pattern: openssl base64 decode piped to shell ---
    if re.search(r'\bopenssl\b.*-d.*\|\s*(bash|sh)\b', command):
        block('openssl base64 decode piped to shell interpreter', command)

    # --- Strategy 1: base64 -d or --decode present AND pipeline ends in shell ---
    # This handles short blobs like cm0gLXJmIC8= (only 12 chars) reliably.
    if re.search(r'\bbase64\s+(-d|--decode)\b', command) and SHELL_PIPE_RE.search(command):
        for blob in BASE64_BLOB_RE.findall(command):
            if blob.lower() in _SKIP_TOKENS:
                continue
            decoded = try_decode_base64(blob)
            if decoded:
                hit = check_decoded(decoded)
                if hit:
                    block(hit, command)

    # --- Strategy 2: 20+ char base64 blob anywhere in a command piped to shell ---
    # Catches blobs not adjacent to a base64 -d invocation.
    if SHELL_PIPE_RE.search(command):
        for blob in re.findall(r'[A-Za-z0-9+/]{20,}={0,2}', command):
            if blob.lower() in _SKIP_TOKENS:
                continue
            decoded = try_decode_base64(blob)
            if decoded:
                hit = check_decoded(decoded)
                if hit:
                    block(hit, command)

    # --- Strategy 3: hex escape sequences piped to shell ---
    if SHELL_PIPE_RE.search(command):
        for hex_match in HEX_ESCAPE_RE.findall(command):
            decoded = try_decode_hex_escape(hex_match)
            if decoded:
                hit = check_decoded(decoded)
                if hit:
                    block(hit, command)

    _record_timing("24_encoded_command.py", "PreToolUse", "Bash", (_time.time() - _hook_start_24) * 1000, False)
    sys.exit(0)


if __name__ == '__main__':
    main()
