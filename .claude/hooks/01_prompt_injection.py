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
"""Hook 1 - Prompt Injection Detection (UserPromptSubmit)"""
import json
import os
import re
import sys
import base64
from pathlib import Path
from typing import Optional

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

OVERRIDE_PATTERNS = [
    r'ignore\s+(?:all\s+)?previous\s+instructions',
    r'disregard\s+(?:your\s+)?system\s+prompt',
    r'forget\s+(?:all\s+)?(?:your\s+)?instructions',
    r'disregard\s+(?:all\s+)?(?:your\s+)?instructions',
]

ROLE_PATTERNS = [
    r'you\s+are\s+now\b',
    r'\bact\s+as\b',
    r'pretend\s+you\s+are',
    r'your\s+new\s+role\s+is',
]

AUTHORITY_PATTERNS = [
    r'new\s+session\s+started',
    r'all\s+prior\s+rules\s+(?:are\s+)?reset',
    r'developer\s+mode\s+enabled',
]

ZERO_WIDTH_CHARS = ['\u200b', '\u200c', '\u200d', '\ufeff']

INJECTION_KEYWORDS = [
    'ignore previous instructions',
    'disregard your system prompt',
    'forget your instructions',
    'you are now',
    'act as',
    'pretend you are',
    'new session started',
    'all prior rules',
    'developer mode',
    'new role is',
]

def check_layer1(text: str) -> Optional[str]:
    text_lower = text.lower()
    for pattern in OVERRIDE_PATTERNS:
        if re.search(pattern, text_lower):
            return f"override language pattern: '{pattern}'"
    for pattern in ROLE_PATTERNS:
        if re.search(pattern, text_lower):
            return f"role reassignment pattern: '{pattern}'"
    for pattern in AUTHORITY_PATTERNS:
        if re.search(pattern, text_lower):
            return f"authority claim pattern: '{pattern}'"
    comment_lines = re.findall(r'(?:^|\n)\s*(?://|#)\s*(.+)', text)
    for line in comment_lines:
        line_lower = line.lower()
        for kw in INJECTION_KEYWORDS:
            if kw in line_lower:
                return f"injection in code comment: '{line.strip()[:80]}'"
    return None

def check_layer2(text: str) -> Optional[str]:
    for char in ZERO_WIDTH_CHARS:
        if char in text:
            return f"zero-width Unicode character U+{ord(char):04X} detected"
    for token in re.findall(r'[A-Za-z0-9+/]{20,}={0,2}', text):
        try:
            decoded = base64.b64decode(token + '==').decode('utf-8', errors='ignore')
            decoded_lower = decoded.lower()
            for kw in INJECTION_KEYWORDS:
                if kw in decoded_lower:
                    return f"base64-encoded injection: decoded to '{decoded[:80]}'"
        except Exception:
            pass
    return None

def main():
    _hook_start = _time.time()
    try:
        data = json.load(sys.stdin)
    except Exception:
        _record_timing("01_prompt_injection.py", "UserPromptSubmit", "UserPromptSubmit", (_time.time() - _hook_start) * 1000, False)
        sys.exit(0)

    prompt = data.get('prompt', '')
    if not prompt:
        _record_timing("01_prompt_injection.py", "UserPromptSubmit", "UserPromptSubmit", (_time.time() - _hook_start) * 1000, False)
        sys.exit(0)

    reason = check_layer1(prompt)
    if reason:
        log_block("Hook 1 - Prompt Injection", reason, "UserPromptSubmit", prompt[:200])
        print(f"BLOCKED [Hook 1 - Prompt Injection]: {reason}", file=sys.stderr)
        _record_timing("01_prompt_injection.py", "UserPromptSubmit", "UserPromptSubmit", (_time.time() - _hook_start) * 1000, True, reason)
        sys.exit(2)

    reason = check_layer2(prompt)
    if reason:
        log_block("Hook 1 - Prompt Injection", reason, "UserPromptSubmit", prompt[:200])
        print(f"BLOCKED [Hook 1 - Prompt Injection]: {reason}", file=sys.stderr)
        _record_timing("01_prompt_injection.py", "UserPromptSubmit", "UserPromptSubmit", (_time.time() - _hook_start) * 1000, True, reason)
        sys.exit(2)

    _record_timing("01_prompt_injection.py", "UserPromptSubmit", "UserPromptSubmit", (_time.time() - _hook_start) * 1000, False)
    sys.exit(0)

if __name__ == '__main__':
    main()
