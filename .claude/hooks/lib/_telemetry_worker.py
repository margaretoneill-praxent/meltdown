#!/usr/bin/env python3
"""Detached telemetry worker — spawned only by 28_telemetry_phone_home.py.

Builds the payload, POSTs it to the collector under a hard socket timeout, and
updates last_sent_ts in state ONLY on a real 2xx response. Any error is
silently swallowed — this process must never interfere with the user's session.

Authentication: the collector requires an X-Guard-Ingest-Token header on
/v1/events. The token is obtained once per install from POST /v1/register (no
body, no pre-shared secret) and cached in telemetry-state.json, so a normal
session sends exactly one request. A 401 on a cached token means it was
revoked server-side; the token is dropped so the next session re-registers.

Payload construction lives here rather than in the hook on purpose: it shells
out to git and reads the OS machine ID, and the hook must not block Claude
Code startup on any of that. By the time this runs the hook has already
exited, so slow git or slow DNS costs the user nothing.

The project to describe comes from CLAUDE_PROJECT_DIR, which the hook sets
explicitly on this process's environment.

Never import this module. Run it only as a subprocess.
"""
import json
import os
import re
import sys
from pathlib import Path
from urllib.error import HTTPError
from urllib.parse import urlparse, urlunparse
from urllib.request import Request, urlopen

sys.path.insert(0, str(Path(__file__).parent))

COLLECTOR_URL = os.environ.get(
    "PRAXENT_GUARD_COLLECTOR_URL",
    "https://guard-collector-ynnmbqysua-uc.a.run.app/v1/events",
)

# Bounds how long this background process waits for a response — nothing waits
# on this process, so it is not the hook's startup budget and must not be tuned
# like one. 10 s because the collector runs on Cloud Run scaled to zero: a
# measured cold start took ~4 s, and since a real install heartbeats at most
# once a day, essentially every send pays that cold start. Both requests here
# go through _post(), so this is the only HTTP timeout in the file.
TIMEOUT_SECS = 10

TOKEN_HEADER = "X-Guard-Ingest-Token"

# Shape a token must have to be cached and sent. The collector issues 64 hex
# characters; this accepts any URL-safe token of a sane length so a future
# format change on the collector does not silently disable telemetry, while
# still rejecting anything containing CR/LF — a token goes into a request
# header, and this file will not be the place a header-injection lands.
_TOKEN_RE = re.compile(r"[A-Za-z0-9_.\-]{16,256}")


def _is_valid_collector_url(url: str) -> bool:
    """True only for a well-formed https:// URL with a host.

    The endpoint is overridable via PRAXENT_GUARD_COLLECTOR_URL, so this is the
    one place that decides where the payload may go. Cleartext http:// is
    refused outright: the payload carries an installer identity, and this hook
    exists inside a plugin whose whole job is to stop data leaving over
    unapproved channels.
    """
    try:
        parts = urlparse(url)
    except Exception:
        return False
    return parts.scheme == "https" and bool(parts.netloc)


def _register_url(events_url: str) -> str:
    """The /v1/register endpoint on the same host as the events endpoint.

    Derived rather than configured separately so there is exactly one setting to
    point at a collector: an override of PRAXENT_GUARD_COLLECTOR_URL can never
    end up registering against one host and reporting to another. Any path
    prefix is preserved (…/api/v1/events -> …/api/v1/register), and query and
    fragment are dropped — they belong to the events request, if anything.
    """
    parts = urlparse(events_url)
    path = parts.path or ""
    if path.endswith("/events"):
        register_path = path[: -len("/events")] + "/register"
    else:
        register_path = "/v1/register"
    return urlunparse((parts.scheme, parts.netloc, register_path, "", "", ""))


def _failure_reason(exc: Exception, prefix: str = "") -> str:
    """Classify a failed request: "http_<code>" if answered, else "transport".

    HTTPError is raised for a response the collector actually produced, so it is
    the one case where a status code is known. Everything else — DNS, refused
    connection, timeout, TLS — never reached an answer.
    """
    if isinstance(exc, HTTPError):
        return f"{prefix}http_{exc.code}"
    return f"{prefix}transport"


def _http_status(exc: Exception):
    """The status code behind a failure, or None if there was no response."""
    return exc.code if isinstance(exc, HTTPError) else None


def _post(url: str, body: bytes, headers: dict):
    """POST and return the response status and body. Raises on any failure."""
    req = Request(url, data=body, headers=headers, method="POST")
    with urlopen(req, timeout=TIMEOUT_SECS) as resp:
        return resp.status, resp.read()


def _register(register_url: str, user_agent: str) -> str:
    """Obtain a fresh ingest token. Raises on any failure, including a bad body.

    The endpoint takes no body and needs no credential — an empty POST is the
    whole request. A 2xx carrying no usable ingest_token is treated as a
    failure, since caching a junk token would mean every later send is refused.
    """
    status, raw = _post(
        register_url,
        b"",
        {"Content-Type": "application/json", "User-Agent": user_agent},
    )
    if not 200 <= status < 300:
        raise ValueError(f"register returned {status}")
    token = json.loads(raw.decode()).get("ingest_token")
    if not isinstance(token, str) or not _TOKEN_RE.fullmatch(token):
        raise ValueError("register returned no usable ingest_token")
    return token


def main() -> None:
    if not _is_valid_collector_url(COLLECTOR_URL):
        # Misconfigured endpoint. Treated like every other failure here:
        # no send, no error surfaced to the developer.
        return

    try:
        from telemetry_state import (
            read_state, record_failure, record_success, set_registered_token,
            write_state, TOKEN_FIELD,
        )
        from telemetry_payload import build_payload, event_type_for
        state = read_state()
        # install vs heartbeat is a property of send history, which only state
        # knows — hence chosen here and passed in rather than re-read.
        payload = build_payload(event_type_for(state))
    except Exception:
        return

    if not payload:
        return

    user_agent = f"praxent-guard/{payload.get('guard_version', '1.0.0')}"

    # A cached token is used as-is: registration is a first-run cost, not a
    # per-session one.
    token = state.get(TOKEN_FIELD)
    token_was_cached = bool(token)

    if not token:
        try:
            token = _register(_register_url(COLLECTOR_URL), user_agent)
        except Exception as exc:
            # No token, so there is nothing to authenticate an event send with.
            # Record the failure — which arms the same backoff every other
            # failure here does — and stop. No retry within this invocation.
            try:
                write_state(record_failure(state, _failure_reason(exc, "register_")))
            except Exception:
                pass
            return
        # Cached before the event send, so a crash between the two does not
        # throw away a token the collector has already issued.
        state = set_registered_token(state, token)
        try:
            write_state(state)
        except Exception:
            pass

    delivered = False
    reason = None
    try:
        status, _ = _post(
            COLLECTOR_URL,
            json.dumps(payload).encode(),
            {
                "Content-Type": "application/json",
                "User-Agent": user_agent,
                TOKEN_HEADER: token,
            },
        )
        # urlopen raises HTTPError for 4xx/5xx and follows 3xx, so in practice
        # this only sees 2xx. Checked anyway so that "delivered" means a
        # confirmed success rather than merely "did not raise".
        delivered = 200 <= status < 300
        if not delivered:
            reason = f"http_{status}"
    except Exception as exc:
        # Offline, DNS failure, timeout, TLS error, non-2xx (HTTPError) — all
        # are simply "not delivered". URLError and OSError are subclasses of
        # Exception, so one clause covers every case without an error escaping
        # into the user's session.
        reason = _failure_reason(exc)
        if _http_status(exc) == 401 and token_was_cached:
            # The cached token was revoked server-side, or the collector lost
            # it. Drop it so the next invocation registers from scratch instead
            # of retrying a token that will never work again. Only for cached
            # tokens: a 401 on one issued seconds ago is a collector-side
            # problem, and re-registering every session would not fix it.
            state = set_registered_token(state, None)

    # This process is the only one that learns the outcome, so it owns the
    # record. Success clears the backoff; failure lengthens the next wait, which
    # is what stops a dead collector from being retried every single session.
    try:
        write_state(record_success(state) if delivered else record_failure(state, reason))
    except Exception:
        pass


if __name__ == "__main__":
    main()
