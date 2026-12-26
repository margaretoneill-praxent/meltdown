#!/usr/bin/env python3
"""Kiro hook helper: appends session/collaboration context to a single log file.

Usage (called from .kiro/hooks/*.json command actions):
    collab_log_capture.py prompt   # UserPromptSubmit
    collab_log_capture.py action   # PostToolUse (write/exec tools only)
    collab_log_capture.py turn     # Stop (end of agent turn)

Reads the hook's session-context JSON from stdin, formats it as a short
Markdown entry, and appends it to COLLABORATION_LOG.md at the workspace root.
Exits 0 and prints nothing, so hook side effects stay silent.
"""

import datetime
import json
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
        entry = "### %s - User prompt\n\n%s\n\n" % (ts, body)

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
                parts.append("%s: %s" % (key, truncate(tool_input[key], 400)))
        detail = "\n".join("- %s" % p for p in parts) or "- (no key parameters captured)"
        entry = "### %s - Agent action\n\nTool: **%s**\n%s\n\n" % (ts, tool, detail)

    elif event == "turn":
        entry = "---\n\n### %s - Agent turn complete\n\n" % ts

    else:
        entry = "### %s - Unrecognized hook event (%s)\n\n" % (ts, event)

    try:
        with open(LOG, "a") as fh:
            fh.write(entry)
    except OSError:
        # Never let logging break the agent turn.
        pass


if __name__ == "__main__":
    main()
