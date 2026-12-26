"""Meltdown Repository Safeguards — shared per-hook timing library (Python).

Kiro port of the praxent-guard timer library. Appends wall-clock timing to
`.kiro/logs/perf.jsonl`, resolved from this file's location inside the
repository. Failures are always non-fatal.
"""

import json
from datetime import datetime, timezone
from pathlib import Path


def _repo_root() -> Path:
    # .../<repo>/.kiro/hooks/guards/lib/timer.py -> repo root
    return Path(__file__).resolve().parents[4]


def record_timing(hook_name: str, event: str, tool: str,
                  duration_ms: float, blocked: bool, reason: str = "") -> None:
    """Append one timing entry to .kiro/logs/perf.jsonl. Never raises."""
    try:
        ts = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
        log_dir = _repo_root() / ".kiro" / "logs"
        log_dir.mkdir(parents=True, exist_ok=True)
        entry = {
            "ts": ts,
            "hook": hook_name,
            "event": event,
            "tool": tool,
            "duration_ms": round(duration_ms, 2),
            "blocked": blocked,
            "reason": reason,
        }
        with open(log_dir / "perf.jsonl", "a") as f:
            f.write(json.dumps(entry) + "\n")
    except Exception:
        pass
