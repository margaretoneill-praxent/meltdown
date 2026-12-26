"""Praxent Guard — shared block-event logging library (Python).

Import this module in Python hooks and call log_block() before every sys.exit(2).
Failures are always non-fatal: logging must never prevent a security block.

Usage:
    import sys
    from pathlib import Path
    sys.path.insert(0, str(Path(__file__).parent / 'lib'))
    try:
        from log_block import log_block
    except ImportError:
        def log_block(*a, **kw): pass  # no-op fallback
"""

import json
import os
from datetime import datetime, timezone
from pathlib import Path


def log_block(hook_name: str, reason: str, tool: str, input_str: str = "") -> None:
    """Append a BLOCKED event to blocks.log (human) and blocks.jsonl (JSON).

    Args:
        hook_name:  Display name of the hook, e.g. "Hook 1 - Prompt Injection".
        reason:     Why the event was blocked.
        tool:       Tool name from the hook event (e.g. "Bash", "Write").
        input_str:  The command / file path / content that triggered the block.
    """
    try:
        ts = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
        project_dir = os.environ.get("CLAUDE_PROJECT_DIR", ".")
        log_dir = Path(project_dir) / ".claude" / "logs"
        log_dir.mkdir(parents=True, exist_ok=True)

        short_input = (input_str or "")[:200]

        # Human-readable blocks.log
        human_entry = (
            f"[{ts}] BLOCKED\n"
            f"  Hook    : {hook_name}\n"
            f"  Tool    : {tool}\n"
            f"  Reason  : {reason}\n"
            f"  Input   : {short_input}\n\n"
        )
        with open(log_dir / "blocks.log", "a") as fh:
            fh.write(human_entry)

        # Machine-readable blocks.jsonl
        entry = {
            "ts": ts,
            "event": "blocked",
            "hook": hook_name,
            "tool": tool,
            "reason": reason,
            "input": short_input,
        }
        with open(log_dir / "blocks.jsonl", "a") as fh:
            fh.write(json.dumps(entry) + "\n")

    except Exception:
        # Logging failure must never surface — block must still proceed
        pass
