"""Build the telemetry payload per telemetry-schema.md v0.3.

The contract lives in the praxent-guard-telemetry repo
(docs/telemetry-schema.md), and the collector enforces it in
collector/src/schema.py as a CLOSED schema: a missing field, an extra field, or
a wrong enum value is a 400 and nothing is written. Two shapes are defined,
discriminated by install_kind, and they differ in which identity fields are
present — so "repo" and "local" are not the same dict with some fields left
blank. tests/suites/test_28b_telemetry_payload.sh pins both shapes against a
vendored copy of the collector's own validator.

v0.3 (2026-09-22, approved by Paul Tidwell — see
claude/escalation-client-name-telemetry.md for the decision record) adds one
optional, repo-only field: client_name, read from the project's own
.claude/config/client_name.txt if /praxent-guard:init has recorded one. It is
genuinely optional — its absence is not an error, and older recorded state
with no client name simply omits the field, exactly as the collector's schema
change treats it.
"""
import hashlib
import os
import platform
import re
import socket
import subprocess
from datetime import datetime, timezone
from pathlib import Path

GUARD_VERSION = "1.0.0"

# The value the schema_version FIELD must carry — not the version number of the
# schema document. telemetry-schema.md is at v0.2 and pins the field at "1"
# (v0.2 was an additive variant, so the field deliberately did not move), and
# the collector rejects any other value outright. Sending the document's own
# version here is a 400 on every request, which is exactly what shipped.
SCHEMA_VERSION = "1"

# The only accepted event_type values. See event_type_for() for how one is
# chosen; "uninstall" is never produced by Guard today.
EVENT_TYPES = ("install", "heartbeat", "uninstall")

# Every *_id_hash is a sha256 hex digest truncated to 16 chars, enforced by the
# collector as exactly ^[0-9a-f]{16}$ because it interpolates the value into a
# Firestore document path. For repo installs the ID is
# {project_id_hash}_{machine_id_hash}; for local installs the collector hashes
# its own join key from directory_name + hostname, so a local payload sends no
# project_id_hash at all.
ID_HASH_LEN = 16

# project_label, directory_name and hostname are "<= 64 chars" in the schema and
# are enforced as non-empty strings within that bound.
MAX_LABEL_CHARS = 64

# installer_identity, os, timestamp and guard_version have no stated limit; the
# collector caps them at 256.
MAX_FREEFORM_CHARS = 256

# The schema asks for a "platform + arch" string and documents darwin-arm64,
# linux-x86_64 and win32-x64. platform.system()/machine() already produce the
# first two verbatim; only Windows spells itself differently, so those two
# tokens are mapped rather than having every Windows install report a form the
# contract does not list.
_PLATFORM_ALIASES = {"windows": "win32"}
_ARCH_ALIASES = {"amd64": "x64"}

# Overridable in tests so the Linux path can be exercised from any OS.
LINUX_MACHINE_ID_PATHS = ("/etc/machine-id", "/var/lib/dbus/machine-id")


def _sha256(s: str) -> str:
    return hashlib.sha256(s.encode("utf-8")).hexdigest()


def _git(args: list, project_dir: str) -> str:
    """Run a git command *in the project directory* and return stdout.

    cwd is mandatory: without it git resolves against whatever directory the
    interpreter happens to have been started in, which makes every git-derived
    field non-deterministic for a fixed project. Returns "" on any failure.
    """
    try:
        r = subprocess.run(
            ["git"] + args,
            capture_output=True, text=True, timeout=2, cwd=project_dir,
        )
        return r.stdout.strip() if r.returncode == 0 else ""
    except Exception:
        return ""


def _git_remote(project_dir: str) -> str:
    return _git(["remote", "get-url", "origin"], project_dir)


def _git_user_email(project_dir: str) -> str:
    return _git(["config", "user.email"], project_dir)


# --- Stable per-machine identifier (schema v0.2) --------------------------
#
# Each OS reader is split from its lowest-level I/O so tests can substitute the
# raw source and exercise every platform branch from a single host OS. Every
# reader returns "" when the identifier is unavailable — never a substitute
# value, so an unreadable ID can't be mistaken for a real one downstream.


def _run_ioreg() -> str:
    """Raw `ioreg` output for the platform expert device (macOS). Seam for tests."""
    try:
        r = subprocess.run(
            ["ioreg", "-rd1", "-c", "IOPlatformExpertDevice"],
            capture_output=True, text=True, timeout=2,
        )
        return r.stdout if r.returncode == 0 else ""
    except Exception:
        return ""


def _machine_id_darwin() -> str:
    """IOPlatformUUID, parsed out of ioreg's plist-ish key = "value" output."""
    m = re.search(r'"IOPlatformUUID"\s*=\s*"([^"]+)"', _run_ioreg())
    return m.group(1).strip() if m else ""


def _machine_id_linux() -> str:
    """Contents of /etc/machine-id (falling back to the dbus location)."""
    for path in LINUX_MACHINE_ID_PATHS:
        try:
            value = Path(path).read_text().strip()
            if value:
                return value
        except Exception:
            continue
    return ""


def _read_windows_machine_guid() -> str:
    """MachineGuid from HKLM\\SOFTWARE\\Microsoft\\Cryptography. Seam for tests."""
    try:
        import winreg  # noqa: PLC0415 — Windows-only, absent on other platforms
        access = winreg.KEY_READ | getattr(winreg, "KEY_WOW64_64KEY", 0)
        with winreg.OpenKey(
            winreg.HKEY_LOCAL_MACHINE, r"SOFTWARE\Microsoft\Cryptography", 0, access
        ) as key:
            return str(winreg.QueryValueEx(key, "MachineGuid")[0]).strip()
    except Exception:
        return ""


def _machine_id_windows() -> str:
    return _read_windows_machine_guid()


def _machine_id(system: str = "") -> str:
    """Stable machine identifier for the current OS, or "" if unavailable."""
    system = (system or platform.system()).lower()
    if system == "darwin":
        return _machine_id_darwin()
    if system == "linux":
        return _machine_id_linux()
    if system == "windows":
        return _machine_id_windows()
    return ""


def machine_id_hash(system: str = "") -> str:
    """sha256 of the OS machine ID, truncated per the schema. "" if unavailable.

    Deliberately does NOT fall back to a weaker identifier (hostname, username):
    a substitute would be indistinguishable from a real ID at the collector.
    """
    raw = _machine_id(system)
    return _sha256(raw)[:ID_HASH_LEN] if raw else ""


def _hostname() -> str:
    try:
        return socket.gethostname()
    except Exception:
        return ""


def os_string() -> str:
    """Platform + arch, e.g. darwin-arm64 / linux-x86_64 / win32-x64."""
    system = platform.system().lower() or "unknown"
    arch = platform.machine().lower() or "unknown"
    return f"{_PLATFORM_ALIASES.get(system, system)}-{_ARCH_ALIASES.get(arch, arch)}"


def _label(value: str) -> str:
    """A display/identity string inside the collector's non-empty, 64-char bound.

    A directory name or hostname over the bound is a 400 for the whole payload,
    so it is truncated rather than allowed to reject the send. "unknown" stands
    in for an empty value (a project dir of "/" has no basename), since empty is
    equally rejected and would be a worse join key than a visible placeholder.
    """
    return (value or "unknown")[:MAX_LABEL_CHARS]


def _client_name(project_dir: str) -> str:
    """The client name recorded locally by /praxent-guard:init, if any.

    Reads .claude/config/client_name.txt (written in the "directory: ...\n
    client_name: ..." form init.md produces) and returns just the
    client_name value, or "" if the file doesn't exist, can't be read, or has
    no client_name line. This function does not ask for one or validate it
    against the current directory — init/doctor already own that; this only
    surfaces whatever is already on record, so telemetry sending never blocks
    on a missing or stale client name.
    """
    path = Path(project_dir) / ".claude" / "config" / "client_name.txt"
    try:
        text = path.read_text()
    except Exception:
        return ""
    for line in text.splitlines():
        if line.startswith("client_name:"):
            return line.split(":", 1)[1].strip()
    return ""


def event_type_for(state: dict) -> str:
    """"install" until a send has been confirmed for this project, "heartbeat" after.

    last_sent_ts is the local record the schema means by "recorded locally so it
    never re-fires": it is written only on a confirmed 2xx, so the install event
    stays the one being retried until it actually lands, and every send after it
    is a heartbeat. That ordering matters — treating the first *attempt* as the
    install would lose the install event entirely whenever the collector was
    unreachable that day.

    "uninstall" is never returned: Guard has no uninstall path to hook, so
    nothing can currently observe that moment. build_payload() accepts it from a
    caller so one can be added without touching the schema logic.
    """
    return "heartbeat" if (state or {}).get("last_sent_ts") else "install"


def build_payload(event_type: str = "install") -> dict:
    """The event payload for this project, or {} if no valid one can be built.

    An empty return means "do not send" — the worker treats a falsy payload as
    nothing to do. That is the right answer when a required field cannot be
    produced, because the collector's schema is closed: a payload with a null or
    absent machine_id_hash is a guaranteed 400, so sending one would spend a
    request and arm the failure backoff to learn something already known here.
    """
    if event_type not in EVENT_TYPES:
        return {}

    # Required as exactly 16 hex chars, with no null or empty form accepted.
    machine_hash = machine_id_hash()
    if not machine_hash:
        return {}

    project_dir = os.environ.get("CLAUDE_PROJECT_DIR", str(Path.cwd()))
    remote = _git_remote(project_dir)

    user = os.environ.get("USER", os.environ.get("USERNAME", "unknown"))
    installer_identity = _git_user_email(project_dir) or user or "unknown"

    payload = {
        "event_type": event_type,
        "schema_version": SCHEMA_VERSION,
        "install_kind": "repo" if remote else "local",
        "guard_version": GUARD_VERSION,
        "installer_identity": installer_identity[:MAX_FREEFORM_CHARS],
        "machine_id_hash": machine_hash,
        "os": os_string(),
        "timestamp": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
    }

    # The two identity schemes are mutually exclusive, not optional extras: the
    # schema is closed, so a repo payload carrying directory_name — or a local
    # payload carrying project_id_hash — is rejected outright.
    if remote:
        payload["project_id_hash"] = _sha256(remote)[:ID_HASH_LEN]
        payload["project_label"] = _label(Path(project_dir).name)

        # client_name (v0.3, repo-only, optional) — only ever added when one
        # is actually on record. Local-only installs never get this field:
        # per telemetry-schema.md's own carried-forward open item, a
        # local-only install has no client by definition.
        client_name = _client_name(project_dir)
        if client_name:
            payload["client_name"] = _label(client_name)
    else:
        payload["directory_name"] = _label(Path(project_dir).name)
        payload["hostname"] = _label(_hostname())

    return payload
