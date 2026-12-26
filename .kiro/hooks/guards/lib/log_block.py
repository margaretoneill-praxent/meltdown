"""Meltdown Repository Safeguards — shared block-event logging library (Python).

Kiro port of the praxent-guard log_block library. Writes block events to
`.kiro/logs/blocks.log` (human) and `.kiro/logs/blocks.jsonl` (machine),
resolved from this file's location inside the repository rather than from
Claude-specific environment variables. Failures are always non-fatal:
logging must never prevent a security block.
"""

import json
from datetime import datetime, timezone
from pathlib import Path


def _repo_root() -> Path:
    # .../<repo>/.kiro/hooks/guards/lib/log_block.py -> repo root
    return Path(__file__).resolve().parents[4]


def log_block(hook_name: str, reason: str, tool: str, input_str: str = "") -> None:
    """Append a BLOCKED event to the Kiro guard logs. Never raises."""
    try:
        ts = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
        log_dir = _repo_root() / ".kiro" / "logs"
        log_dir.mkdir(parents=True, exist_ok=True)

        short_input = (input_str or "")[:200]

        human_entry = (
            f"[{ts}] BLOCKED\n"
            f"  Hook    : {hook_name}\n"
            f"  Tool    : {tool}\n"
            f"  Reason  : {reason}\n"
            f"  Input   : {short_input}\n\n"
        )
        with open(log_dir / "blocks.log", "a") as fh:
            fh.write(human_entry)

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
        pass
