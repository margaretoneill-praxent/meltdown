#!/usr/bin/env python3
# Meltdown Repository Safeguard 3 — Credential Scan (PreToolUse on shell and
# file-write tools: execute_bash, control_bash_process, fs_write, str_replace,
# fs_append). Kiro port of praxent-guard hook 03. Detection logic is
# unchanged; only the stdin payload parsing (Kiro tool_input keys and the
# config path) was adapted.
# DRY-RUN RESULTS (verified live, Requirements 16.6, 16.7):
#   benign  {"tool_name":"execute_bash","tool_input":{"command":"npm run test:unit -w @meltdown/app"}} -> exit 0
#   trigger fs_write payload whose text field carries a synthetic AWS-style
#           access key built by concatenating the AKIA prefix with sixteen
#           uppercase alphanumeric characters -> exit 2,
#           BLOCKED pattern 'AKIA[0-9A-Z]{16}' detected on the synthetic key
"""Guard 3 - Credential Scan (PreToolUse Bash/Write, UserPromptSubmit)"""
import json
import math
import os
import re
import sys
from typing import Optional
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

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
# Kiro adaptation: patterns ship inside the repository guard tree.
PATTERNS_FILE = str(Path(SCRIPT_DIR) / "config" / "credential_patterns.txt")

UUID_RE = re.compile(r'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$', re.IGNORECASE)
GIT_SHA_RE = re.compile(r'^v[0-9]+\.[0-9]+\.[0-9]+-[0-9a-f]+$', re.IGNORECASE)
BARE_SHA_RE = re.compile(r'^[0-9a-f]{40}$', re.IGNORECASE)
PLACEHOLDER_RE = re.compile(r'YOUR_[A-Z_]+_HERE|<[A-Z_]+>|\$\{[A-Z_]+\}|\$[A-Z_]+', re.IGNORECASE)


def load_patterns():
    patterns = []
    try:
        with open(PATTERNS_FILE) as f:
            for line in f:
                line = line.strip()
                if line and not line.startswith('#'):
                    try:
                        patterns.append(re.compile(line))
                    except re.error:
                        pass
    except FileNotFoundError:
        pass
    return patterns


def shannon_entropy(s: str) -> float:
    if not s:
        return 0.0
    freq = {}
    for c in s:
        freq[c] = freq.get(c, 0) + 1
    total = len(s)
    return -sum((count / total) * math.log2(count / total) for count in freq.values())


def is_excluded_token(token: str) -> bool:
    if UUID_RE.match(token):
        return True
    if BARE_SHA_RE.match(token):
        return True
    if GIT_SHA_RE.match(token):
        return True
    return False


def check_entropy(text: str) -> Optional[str]:
    for token in re.findall(r'[A-Za-z0-9+/\-_]{40,}', text):
        if is_excluded_token(token):
            continue
        entropy = shannon_entropy(token)
        if entropy > 4.5:
            return f"high-entropy token (entropy={entropy:.2f}): '{token[:40]}...'"
    return None


def extract_text(data: dict) -> Optional[str]:
    """Kiro payload adaptation.

    Kiro's PreToolUse payload is {"tool_name": "...", "tool_input": {...}}.
    Shell tools carry the command under tool_input.command; the file-write
    tools expose their content under Kiro-specific keys (fs_write/fs_append:
    text; str_replace: newStr/oldStr) plus the target path.
    """
    tool_input = data.get('tool_input', {})
    if isinstance(tool_input, dict):
        for key in ('command', 'content', 'text', 'newStr', 'oldStr', 'path'):
            value = tool_input.get(key)
            if isinstance(value, str) and value:
                return value
    prompt = data.get('prompt')
    if isinstance(prompt, str) and prompt:
        return prompt
    return None


def main():
    _hook_start = _time.time()
    try:
        data = json.load(sys.stdin)
    except Exception:
        _record_timing("guard_03_credential_scan.py", "unknown", "unknown", (_time.time() - _hook_start) * 1000, False)
        sys.exit(0)

    text = extract_text(data)
    if not text:
        _record_timing("guard_03_credential_scan.py", data.get('hook_event_name', 'unknown'), data.get('tool_name', data.get('hook_event_name', 'unknown')), (_time.time() - _hook_start) * 1000, False)
        sys.exit(0)

    if PLACEHOLDER_RE.search(text):
        _record_timing("guard_03_credential_scan.py", data.get('hook_event_name', 'unknown'), data.get('tool_name', data.get('hook_event_name', 'unknown')), (_time.time() - _hook_start) * 1000, False)
        sys.exit(0)

    tool = data.get('tool_name', data.get('hook_event_name', 'unknown'))
    event = data.get('hook_event_name', 'unknown')
    patterns = load_patterns()
    for pattern in patterns:
        m = pattern.search(text)
        if m:
            matched = m.group(0)[:60]
            reason = f"pattern '{pattern.pattern[:40]}' detected — '{matched}'"
            log_block("Guard 3 - Credential Scan", reason, tool, text[:200])
            print(f"BLOCKED [Guard 3 - Credential Scan]: {reason}", file=sys.stderr)
            _record_timing("guard_03_credential_scan.py", event, tool, (_time.time() - _hook_start) * 1000, True, reason)
            sys.exit(2)

    reason = check_entropy(text)
    if reason:
        log_block("Guard 3 - Credential Scan", reason, tool, text[:200])
        print(f"BLOCKED [Guard 3 - Credential Scan]: {reason} detected", file=sys.stderr)
        _record_timing("guard_03_credential_scan.py", event, tool, (_time.time() - _hook_start) * 1000, True, reason)
        sys.exit(2)

    _record_timing("guard_03_credential_scan.py", event, tool, (_time.time() - _hook_start) * 1000, False)
    sys.exit(0)


if __name__ == '__main__':
    main()
