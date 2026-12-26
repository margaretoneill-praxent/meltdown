#!/usr/bin/env python3
"""Kiro hook helper: appends session/collaboration context to a single log file.

Usage (called from .kiro/hooks/*.json command actions):
    collab_log_capture.py prompt   # UserPromptSubmit
    collab_log_capture.py action   # PostToolUse (write/exec tools only)
    collab_log_capture.py turn     # Stop (end of agent turn)

Reads the hook's session-context JSON from stdin, formats it as a short
Markdown entry, and appends it to COLLABORATION_LOG.md at the workspace root.
Entries are written Prettier-clean (Req 16.4: the pre-commit format check
covers this file). Exits 0 and prints nothing, so hook side effects stay silent.
"""

import datetime
import json
import re
import sys

LOG = "/Users/margaretoneill/Desktop/Nymbus/Meltdown/COLLABORATION_LOG.md"
HEADER = (
    "# Meltdown - Collaboration & Session Context Log\n\n"
    "Auto-captured in real time by Kiro hooks. This file tells the story of "
    "the development process: the prompts written, the decisions made, and "
    "the actions taken, as they happen.\n\n"
)

DETAIL_KEYS = [
    "path",
    "targetFile",
    "filePath",
    "file",
    "sourcePath",
    "destinationPath",
    "command",
    "query",
    "url",
    "explanation",
    "title",
]


def find(payload, *names):
    for name in names:
        value = payload.get(name)
        if value:
            return value
    return None


def truncate(value, limit):
    text = str(value).strip()
    if len(text) > limit:
        text = text[:limit] + " ...[truncated]"
    return text


def longest_backtick_run(text):
    longest = run = 0
    for ch in text:
        run = run + 1 if ch == "`" else 0
        longest = max(longest, run)
    return longest


def inline_code(value):
    """Render a value as one-line inline code, which Prettier leaves verbatim."""
    text = " ".join(str(value).split())
    runs = {len(r) for r in re.findall(r"`+", text)}
    size = 1
    while size in runs:
        size += 1
    ticks = "`" * size
    pad = " " if text.startswith("`") or text.endswith("`") else ""
    return "%s%s%s%s%s" % (ticks, pad, text, pad, ticks)


def fenced(value):
    """Render text as a fenced block, which Prettier leaves verbatim."""
    # Prettier trims whitespace-only lines inside fences, so strip trailing
    # whitespace per line up front to keep appended entries format-stable.
    text = "\n".join(
        line.rstrip() for line in str(value).replace("\r\n", "\n").split("\n")
    ).rstrip()
    fence = "`" * max(3, longest_backtick_run(text) + 1)
    return "%stext\n%s\n%s" % (fence, text, fence)


def main():
    event = sys.argv[1] if len(sys.argv) > 1 else "unknown"
    try:
        payload = json.load(sys.stdin)
        if not isinstance(payload, dict):
            payload = {}
    except Exception:
        payload = {}

    ts = datetime.datetime.now().strftime("%Y-%m-%d %H:%M:%S")

    if event == "prompt":
        text = find(payload, "prompt", "userPrompt", "text", "message")
        body = truncate(text, 4000) if text else "(payload contained no prompt text)"
        entry = "### %s - User prompt\n\n%s\n" % (ts, fenced(body))

    elif event == "action":
        tool = find(payload, "tool_name", "toolName", "tool") or "unknown tool"
        tool_input = find(
            payload, "tool_input", "toolInput", "input", "arguments", "params", "parameters"
        )
        if not isinstance(tool_input, dict):
            tool_input = {"input": tool_input} if tool_input else {}
        parts = []
        for key in DETAIL_KEYS:
            if tool_input.get(key):
                parts.append("%s: %s" % (key, inline_code(truncate(tool_input[key], 400))))
        detail = "\n".join("- %s" % p for p in parts) or "- (no key parameters captured)"
        entry = "### %s - Agent action\n\nTool: **%s**\n\n%s\n" % (ts, tool, detail)

    elif event == "turn":
        entry = "---\n\n### %s - Agent turn complete\n" % ts

    else:
        entry = "### %s - Unrecognized hook event (%s)\n\n" % (ts, event)

    try:
        # Entries are separated by a leading blank line and end with a single
        # newline, so the file stays Prettier-clean after every append.
        with open(LOG, "a+") as fh:
            fh.seek(0, 2)
            fh.write(("\n" if fh.tell() > 0 else "") + entry)
    except OSError:
        # Never let logging break the agent turn.
        pass


if __name__ == "__main__":
    main()
