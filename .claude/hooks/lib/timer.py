"""Praxent Guard — shared per-hook timing library (Python).

Import and call record_timing() near every sys.exit() to log wall-clock
execution time to .claude/logs/perf.jsonl.
Failures are always non-fatal.

Usage:
    import sys, os, time as _time
    from pathlib import Path
    sys.path.insert(0, str(Path(__file__).parent / 'lib'))
    try:
        from timer import record_timing as _record_timing
    except ImportError:
        def _record_timing(*a, **kw): pass

    _hook_start = _time.time()
    # ... hook logic ...
    _record_timing("hook_name", "event", "tool", (_time.time()-_hook_start)*1000, False)
"""
import json
import os
import time
from datetime import datetime, timezone
from pathlib import Path


def record_timing(hook_name: str, event: str, tool: str,
                  duration_ms: float, blocked: bool, reason: str = "") -> None:
    """Append one timing entry to .claude/logs/perf.jsonl. Never raises."""
    try:
        ts = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
        log_dir = Path(os.environ.get("CLAUDE_PROJECT_DIR", ".")) / ".claude" / "logs"
        log_dir.mkdir(parents=True, exist_ok=True)
        entry = {
            "ts": ts,
            "hook": hook_name,
            "event": event,
            "tool": tool,
            "duration_ms": round(duration_ms, 2),
            "blocked": blocked,
            # Recorded whichever way `blocked` went. Previously dropped unless
            # blocked was true, which silently discarded the reason on every
            # allow path — so an allow could not be told apart from a skip in
            # perf.jsonl even when the hook had passed one.
            "reason": reason,
        }
        with open(log_dir / "perf.jsonl", "a") as f:
            f.write(json.dumps(entry) + "\n")
    except Exception:
        pass
