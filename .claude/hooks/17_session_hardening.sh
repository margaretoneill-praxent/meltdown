#!/usr/bin/env bash
# Praxent Guard dedup: skip if the plugin auto-registered this hook AND a
# committed copy also exists in this project (see lib/dedup_guard.sh).
source "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/lib/dedup_guard.sh" 2>/dev/null && skip_if_duplicate "${BASH_SOURCE[0]}" && exit 0
# Hook 17 - Session Hardening
# Event: SessionStart
# Checks: root user, model version pins, credential age

# Emergency bypass
if [ "${HOOK_EMERGENCY_BYPASS:-}" = "1" ]; then
  exit 0
fi

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck disable=SC1091
source "$SCRIPT_DIR/lib/log_block.sh" 2>/dev/null || true
source "$SCRIPT_DIR/lib/timer.sh" 2>/dev/null || true

# Read stdin (required by hook protocol, but not used for SessionStart checks)
INPUT=$(cat)
_HOOK_START=$(python3 -c "import time; print(int(time.time()*1000))" 2>/dev/null || echo 0)

# ---------------------------------------------------------------------------
# CHECK 1 — Root user
# ---------------------------------------------------------------------------
current_uid=$(id -u)
if [ "$current_uid" = "0" ]; then
  log_block "17_session_hardening.sh" "Claude Code running as root (UID 0)" "SessionStart" "uid=0"
  echo "BLOCKED [Hook 17 - Session Hardening]: Claude Code is running as root (UID 0). This is not permitted. Switch to a non-privileged user account. Running as root means prompt injection has full system access." >&2
  { _HOOK_END=$(python3 -c "import time; print(int(time.time()*1000))" 2>/dev/null || echo 0); record_timing "17_session_hardening.sh" "SessionStart" "SessionStart" "$((_HOOK_END - _HOOK_START))" "true" "Claude Code running as root (UID 0)"; } 2>/dev/null || true
  exit 2
fi

# ---------------------------------------------------------------------------
# CHECK 2 — Model version pins
# ---------------------------------------------------------------------------
# Valid pattern: claude-<name>-<version_parts>-<YYYYMMDD>
# e.g. claude-sonnet-4-20250514, claude-haiku-4-5-20251001
PINNED_RE='^claude-[a-z]+-[0-9]+(-[0-9]+)*-[0-9]{8}$'

for var_name in ANTHROPIC_DEFAULT_SONNET_MODEL ANTHROPIC_DEFAULT_OPUS_MODEL ANTHROPIC_DEFAULT_HAIKU_MODEL; do
  val="${!var_name:-}"
  if [ -n "$val" ]; then
    if ! [[ "$val" =~ $PINNED_RE ]]; then
      log_block "17_session_hardening.sh" "unpinned model alias: ${var_name}=${val}" "SessionStart" "${var_name}=${val}"
      echo "BLOCKED [Hook 17 - Session Hardening]: Model version '${var_name}' is set to '${val}' which is an alias or unpinned version. Use a fully-versioned model ID (e.g., claude-sonnet-4-20250514)." >&2
      { _HOOK_END=$(python3 -c "import time; print(int(time.time()*1000))" 2>/dev/null || echo 0); record_timing "17_session_hardening.sh" "SessionStart" "SessionStart" "$((_HOOK_END - _HOOK_START))" "true" "unpinned model alias: ${var_name}=${val}"; } 2>/dev/null || true
      exit 2
    fi
  fi
done

# ---------------------------------------------------------------------------
# CHECK 3 — Credential age (warn only)
# ---------------------------------------------------------------------------
if [ -n "${ANTHROPIC_API_KEY:-}" ]; then
  if [[ "$ANTHROPIC_API_KEY" =~ ^sk-ant- ]]; then
    echo "WARNING [Hook 17]: Static API key detected. Consider using short-lived session tokens for production deployments." >&2
  fi
fi

{ _HOOK_END=$(python3 -c "import time; print(int(time.time()*1000))" 2>/dev/null || echo 0); record_timing "17_session_hardening.sh" "SessionStart" "SessionStart" "$((_HOOK_END - _HOOK_START))" "false" ""; } 2>/dev/null || true
exit 0
