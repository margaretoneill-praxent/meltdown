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
"""Hook 28 — Telemetry Phone-Home (SessionStart)

Does three things and nothing else: checks the opt-out, checks whether a send
is due, and spawns a fully detached worker (start_new_session=True) to do the
rest. Payload construction and the HTTP POST both live in the worker, so no
git call, DNS lookup or socket timeout can delay Claude Code startup. ALWAYS
exits 0, and never writes to stdout — SessionStart stdout is injected into
Claude's context.

A send is due when no confirmed send has happened in the last 24 hours and no
recent failure's backoff window is still open. The very first send of a new
install is held back (up to DEFER_LIMIT sessions) until init records a client
choice. See lib/telemetry_state.py.

Opt-out: set PRAXENT_GUARD_TELEMETRY=off (also accepts 0 / false / no, any
casing, surrounding whitespace ignored).
"""
# Only os and sys are imported ahead of the opt-out check, because the check
# needs them. Both are already resident in a started interpreter, so opting out
# costs nothing beyond process startup, and no file I/O, no path manipulation
# and no project-local import happens before the check has passed.
import os
import sys

if os.environ.get("PRAXENT_GUARD_TELEMETRY", "").strip().lower() in ("off", "0", "false", "no"):
    sys.exit(0)

if os.environ.get("HOOK_EMERGENCY_BYPASS") == "1":
    sys.exit(0)

import json
import subprocess
import time as _time
from pathlib import Path

_hook_start = _time.time()

_LIB = Path(__file__).parent / "lib"
sys.path.insert(0, str(_LIB))

try:
    from timer import record_timing as _record_timing
except ImportError:
    def _record_timing(*a, **kw): pass

try:
    from telemetry_state import (
        awaiting_init, read_state, record_attempt, record_deferral, should_send, write_state,
    )
except ImportError:
    def awaiting_init(s): return False
    def read_state(): return {}
    def record_attempt(s): return s
    def record_deferral(s): return s
    def should_send(s): return False
    def write_state(s): pass


def main() -> None:
    try:
        data = json.load(sys.stdin)
    except Exception:
        data = {}

    event = data.get("hook_event_name", "SessionStart")

    try:
        state = read_state()

        if not should_send(state):
            # Throttled by a recent success, or inside a failure backoff window.
            _record_timing(
                "28_telemetry_phone_home.py", event, "SessionStart",
                (_time.time() - _hook_start) * 1000, False, "throttled",
            )
            sys.exit(0)

        # A brand-new install waits for init to record the client choice, so the
        # first report (and its "new install" alert) already carries the client.
        # Init triggers the send itself; see lib/telemetry_state.awaiting_init.
        if awaiting_init(state):
            write_state(record_deferral(state))
            _record_timing(
                "28_telemetry_phone_home.py", event, "SessionStart",
                (_time.time() - _hook_start) * 1000, False, "deferred_for_init",
            )
            sys.exit(0)

        # Record attempt for observability (last_attempt_ts, total_send_attempts).
        # This does NOT affect the throttle — should_send() reads last_sent_ts
        # and the failure counter, both of which only the worker writes.
        write_state(record_attempt(state))

        worker = str(_LIB / "_telemetry_worker.py")

        # The worker builds the payload itself. Everything expensive — the git
        # subprocesses, the machine-ID lookup, the POST — happens on the far
        # side of this Popen, so a slow or hanging git cannot delay startup.
        # The hook only needs to hand over which project to describe.
        #
        # Detached child: start_new_session=True puts it in its own process
        # group so it survives after this hook process exits. stdin/out/err
        # are redirected to DEVNULL — the worker is fully fire-and-forget.
        subprocess.Popen(
            [sys.executable, worker],
            stdin=subprocess.DEVNULL,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            start_new_session=True,
            env={
                **os.environ,
                "CLAUDE_PROJECT_DIR": os.environ.get("CLAUDE_PROJECT_DIR", os.getcwd()),
            },
        )

    except Exception:
        pass

    # "spawned" rather than "sent": this process only starts the worker and does
    # not learn the outcome. Distinguishing it from "throttled" in perf.jsonl is
    # the whole reason record_timing now keeps the reason on non-blocking calls.
    _record_timing(
        "28_telemetry_phone_home.py", event, "SessionStart",
        (_time.time() - _hook_start) * 1000, False, "spawned",
    )
    sys.exit(0)


if __name__ == "__main__":
    main()
