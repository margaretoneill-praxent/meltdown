"""Read/write telemetry-state.json. Fail-safe, never raises.

Two independent gates decide whether a session may attempt a send:

  success throttle   at most one send per THROTTLE_HOURS after a confirmed 2xx
  failure backoff    after a failed attempt, wait a doubling interval before
                     retrying — 15 min, 30 min, 1 h, … capped at 24 h

The backoff exists because the success throttle keys on last_sent_ts, which a
failing collector never sets. Without it, an unreachable, misconfigured, or
not-yet-live endpoint means every single session start spawns a worker and
attempts a POST, forever, with no upper bound on the retry rate.
"""
import json
import os
from datetime import datetime, timezone, timedelta
from pathlib import Path

THROTTLE_HOURS = 24

# Failure backoff: BACKOFF_BASE doubles per consecutive failure, capped at
# BACKOFF_MAX. The cap is deliberately equal to the success throttle, so a
# permanently dead collector settles at the same one-attempt-per-day rate as a
# healthy one rather than going quiet for good.
BACKOFF_BASE = timedelta(minutes=15)
BACKOFF_MAX = timedelta(hours=24)

_DEFAULTS: dict = {
    "last_attempt_ts": None,
    "last_sent_ts": None,
    "last_failure_ts": None,
    "consecutive_failures": 0,
    # Why the last attempt failed: "http_<code>" when the collector answered and
    # refused, "transport" when the request never got an answer, each prefixed
    # with "register_" if it was the /v1/register call rather than /v1/events.
    # Diagnostic only — nothing in this module branches on it.
    "last_failure_reason": None,
    # Per-install ingest token issued by POST /v1/register, sent back as the
    # X-Guard-Ingest-Token header on every /v1/events POST. Cached so a normal
    # session skips registration entirely. Cleared when the collector rejects it
    # (401), which is how a server-side revocation leads to re-registration.
    "registered_token": None,
    # Counts send attempts, not sessions — it is bumped only when a worker is
    # actually spawned, so throttled and backed-off sessions do not appear here.
    # Named for what it measures; see the note in record_attempt().
    "total_send_attempts": 0,
    # Sessions that held back the first send because init had not yet recorded a
    # client choice. See awaiting_init().
    "deferred_sessions": 0,
}

# How many sessions a brand-new install may hold back its first send while it
# waits for /praxent-guard:init. The cap keeps a developer who never runs init
# (a clone with committed hooks, say) from going unreported forever.
DEFER_LIMIT = 3

# Callers refer to the token through set_registered_token()/read_state() rather
# than by key, so the field name stays known only here.
TOKEN_FIELD = "registered_token"

# Renamed field -> its replacement, applied on read so existing state files keep
# their history instead of silently restarting from zero.
_RENAMED_FIELDS = {"total_sessions": "total_send_attempts"}


def _state_path() -> Path:
    project_dir = os.environ.get("CLAUDE_PROJECT_DIR", ".")
    return Path(project_dir) / ".claude" / "telemetry-state.json"


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _stamp() -> str:
    return _now().strftime("%Y-%m-%dT%H:%M:%SZ")


def _parse(ts) -> datetime:
    """Parse a stored timestamp. Raises if unusable — callers decide the fallback."""
    return datetime.fromisoformat(str(ts).replace("Z", "+00:00"))


def read_state() -> dict:
    """Return state dict merged with defaults. Never raises.

    A corrupt, truncated, or unreadable file yields the defaults, which reads as
    "no prior state" — the hook then behaves exactly as it would on first run.
    """
    try:
        p = _state_path()
        if p.exists():
            with open(p) as f:
                data = json.load(f)
            if isinstance(data, dict):
                for old, new in _RENAMED_FIELDS.items():
                    if old in data:
                        data.setdefault(new, data[old])
                        del data[old]
                return {**_DEFAULTS, **data}
    except Exception:
        pass
    return dict(_DEFAULTS)


def write_state(state: dict) -> None:
    """Persist state to disk atomically, owner-readable only. No-op on any error.

    Written to a temp file in the same directory and renamed, so a crash or a
    concurrent reader never observes a half-written file. os.replace is atomic
    within a filesystem.

    The file holds registered_token, a real credential, so it is 0600. The mode
    is set on the temp file: os.replace carries the temp file's inode — and
    therefore its mode — across, so the state file is never briefly readable at
    the umask default, and every write re-tightens it. That last part matters
    because a state file written before the token existed is sitting there at
    whatever the umask allowed, and only a fresh write can fix it.
    """
    try:
        p = _state_path()
        p.parent.mkdir(parents=True, exist_ok=True)
        tmp = p.with_suffix(".json.tmp")
        # O_CREAT's mode is ignored for a file that already exists, which a
        # crashed earlier write can leave behind — hence the explicit chmod.
        fd = os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
        with open(fd, "w") as f:
            json.dump(state, f, indent=2)
            f.write("\n")
        os.chmod(tmp, 0o600)
        os.replace(tmp, p)
    except Exception:
        pass


def backoff_delay(consecutive_failures: int) -> timedelta:
    """Required wait after N consecutive failures. Doubles per failure, capped."""
    n = int(consecutive_failures or 0)
    if n <= 0:
        return timedelta(0)
    # Cap the exponent before shifting so a large stored value can't produce a
    # huge intermediate.
    steps = min(n - 1, 32)
    return min(BACKOFF_BASE * (2 ** steps), BACKOFF_MAX)


def _in_backoff(state: dict) -> bool:
    """True when a previous failure's backoff window has not yet elapsed."""
    failures = int(state.get("consecutive_failures") or 0)
    if failures <= 0:
        return False
    last_failure = state.get("last_failure_ts")
    if not last_failure:
        return False
    try:
        elapsed = _now() - _parse(last_failure)
    except Exception:
        # Unparseable timestamp — treat as expired rather than blocking forever.
        return False
    return elapsed < backoff_delay(failures)


def should_send(state: dict) -> bool:
    """True when a send may be attempted now."""
    # Failure backoff takes precedence: a collector that just refused us should
    # not be retried on the next session regardless of send history.
    if _in_backoff(state):
        return False

    last = state.get("last_sent_ts")  # success throttle keys on confirmed sends only
    if not last:
        return True
    try:
        return (_now() - _parse(last)) >= timedelta(hours=THROTTLE_HOURS)
    except Exception:
        return True


def awaiting_init(state: dict) -> bool:
    """True when the first send should wait for init to record a client choice.

    The first session of a plugin install starts before the developer has run
    /praxent-guard:init, so a send then would register the install with no client
    name and post a "new install" alert that says so. Holding that one send back
    lets init write the name first (init triggers the send itself when it is done).

    It applies to a brand-new install only: once a token or a confirmed send
    exists it never applies again. "Decided" means client_name.txt exists, or
    init recorded a skip in .claude/logs/client_name_skipped. After DEFER_LIMIT
    held-back sessions the send goes out anyway.
    """
    if state.get(TOKEN_FIELD) or state.get("last_sent_ts"):
        return False
    if int(state.get("deferred_sessions") or 0) >= DEFER_LIMIT:
        return False
    claude_dir = Path(os.environ.get("CLAUDE_PROJECT_DIR", ".")) / ".claude"
    decided = (claude_dir / "config" / "client_name.txt").exists() or (
        claude_dir / "logs" / "client_name_skipped"
    ).exists()
    return not decided


def record_deferral(state: dict) -> dict:
    """Return updated state with the held-back-session counter bumped."""
    return {**state, "deferred_sessions": int(state.get("deferred_sessions") or 0) + 1}


def record_attempt(state: dict) -> dict:
    """Return updated state with current attempt timestamp and counter bumped.

    Called only when a send is actually being attempted, so the counter measures
    attempts. It was previously named total_sessions, which it never was: a
    throttled or backed-off session does not reach this function. Counting true
    sessions would mean writing state on every SessionStart, including the paths
    that deliberately do no work at all, and nothing consumes a local session
    count — the field is never transmitted, so install and session totals come
    from the collector's own records.
    """
    return {
        **state,
        "last_attempt_ts": _stamp(),
        "total_send_attempts": int(state.get("total_send_attempts") or 0) + 1,
    }


def record_success(state: dict) -> dict:
    """Return updated state for a confirmed 2xx: clears any accumulated backoff."""
    return {
        **state,
        "last_sent_ts": _stamp(),
        "last_failure_ts": None,
        "last_failure_reason": None,
        "consecutive_failures": 0,
    }


def record_failure(state: dict, reason: str = None) -> dict:
    """Return updated state for a failed attempt, lengthening the next wait.

    `reason` is recorded verbatim for diagnosis only; the backoff schedule is
    identical whichever failure occurred. It exists so that "never managed to
    register" is distinguishable after the fact from "registered, but the event
    send was refused" — two very different problems that otherwise leave
    byte-identical state behind.
    """
    return {
        **state,
        "last_failure_ts": _stamp(),
        "last_failure_reason": reason,
        "consecutive_failures": int(state.get("consecutive_failures") or 0) + 1,
    }


def set_registered_token(state: dict, token) -> dict:
    """Return updated state carrying `token` (None clears it)."""
    return {**state, TOKEN_FIELD: token or None}
