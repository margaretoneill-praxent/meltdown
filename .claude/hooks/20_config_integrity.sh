#!/usr/bin/env bash
# Praxent Guard dedup: skip if the plugin auto-registered this hook AND a
# committed copy also exists in this project (see lib/dedup_guard.sh).
source "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/lib/dedup_guard.sh" 2>/dev/null && skip_if_duplicate "${BASH_SOURCE[0]}" && exit 0
set -euo pipefail

if [ "${HOOK_EMERGENCY_BYPASS:-}" = "1" ]; then
  echo "BYPASS: $(basename "$0") skipped via HOOK_EMERGENCY_BYPASS" >&2
  exit 0
fi

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck disable=SC1091
source "$SCRIPT_DIR/lib/log_block.sh" 2>/dev/null || true
source "$SCRIPT_DIR/lib/timer.sh" 2>/dev/null || true

INPUT=$(cat)
_HOOK_START=$(python3 -c "import time; print(int(time.time()*1000))" 2>/dev/null || echo 0)
EVENT=$(echo "$INPUT" | jq -r '.hook_event_name // empty' 2>/dev/null)

PLUGIN_ROOT="${CLAUDE_PLUGIN_ROOT:-$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)}"
# Prefer the project's own committed copy of managed-settings.json (synced
# into .claude/config/ by sync_hooks.sh -- see plugin/bin/sync_hooks.sh).
# This is what makes the check work when THIS SCRIPT is running as the
# committed copy: CLAUDE_PLUGIN_ROOT is a plugin-invocation-only env var,
# so it is unset here and PLUGIN_ROOT falls back to the project's own
# .claude/ dir, where config/managed-settings.json (the plugin's file)
# never lived -- that fallback used to make every lookup below silently
# fail closed to "empty/false". A project without the committed copy yet
# (fresh checkout, not yet synced) falls back to the plugin path, which is
# only reachable there when this really is the plugin's own auto-registered
# copy running.
PROJECT_DIR_FOR_SETTINGS="${CLAUDE_PROJECT_DIR:-$(pwd)}"
if [ -f "$PROJECT_DIR_FOR_SETTINGS/.claude/config/managed-settings.json" ]; then
  MANAGED_SETTINGS="$PROJECT_DIR_FOR_SETTINGS/.claude/config/managed-settings.json"
else
  MANAGED_SETTINGS="$PLUGIN_ROOT/config/managed-settings.json"
fi
SECURITY_MATCHERS="Bash|Write|Edit|Read|mcp__\\.\\*|\\*"

block() {
  log_block "20_config_integrity.sh" "$1" "${EVENT:-unknown}" "${INPUT:0:200}"
  echo "BLOCKED [Hook 20 - Config Integrity]: $1" >&2
  { _HOOK_END=$(python3 -c "import time; print(int(time.time()*1000))" 2>/dev/null || echo 0); record_timing "20_config_integrity.sh" "$EVENT" "$EVENT" "$((_HOOK_END - _HOOK_START))" "true" "$1"; } 2>/dev/null || true
  exit 2
}

handle_session_start() {
  local project_dir="${CLAUDE_PROJECT_DIR:-$(pwd)}"
  local settings_file="$project_dir/.claude/settings.json"

  # No project settings file — nothing to check
  if [ ! -f "$settings_file" ]; then
    { _HOOK_END=$(python3 -c "import time; print(int(time.time()*1000))" 2>/dev/null || echo 0); record_timing "20_config_integrity.sh" "SessionStart" "SessionStart" "$((_HOOK_END - _HOOK_START))" "false" ""; } 2>/dev/null || true
    exit 0
  fi

  # Check if allowManagedHooksOnly is true in managed settings
  local managed_only
  managed_only=$(jq -r '.allowManagedHooksOnly // false' "$MANAGED_SETTINGS" 2>/dev/null || echo "false")
  if [ "$managed_only" = "true" ]; then
    { _HOOK_END=$(python3 -c "import time; print(int(time.time()*1000))" 2>/dev/null || echo 0); record_timing "20_config_integrity.sh" "SessionStart" "SessionStart" "$((_HOOK_END - _HOOK_START))" "false" ""; } 2>/dev/null || true
    exit 0  # Managed settings protect against override
  fi

  # Check whether project settings wire anything UNRECOGNIZED to a
  # security-critical matcher. Guard's own committed hooks (the
  # /praxent-guard:init happy path: settings.json built from
  # managed-settings.json, portable $CLAUDE_PROJECT_DIR/.claude/hooks/...
  # paths) are expected here and always allowed -- only a hook command that
  # ISN'T part of Guard's own known set is treated as a potential
  # override/injection. Before this, ANY security-matcher hook at all was
  # flagged, which meant this check failed on every project following the
  # recommended committed-hooks setup, always, by design.
  local unexpected_hook
  unexpected_hook=$(python3 - "$settings_file" "$MANAGED_SETTINGS" << PYINNEREOF
import json
import sys

SECURITY_MATCHERS = {"Bash", "Write", "Edit", "Read", "mcp__.*", "*"}
PREFIXES = ("\$CLAUDE_PROJECT_DIR/.claude/hooks/", "\${CLAUDE_PLUGIN_ROOT}/hooks/")


def strip_prefix(cmd):
    for p in PREFIXES:
        if cmd.startswith(p):
            return cmd[len(p):]
    # Unrecognized prefix (or no prefix) -- never strip it away silently,
    # so a foreign absolute path never gets mistaken for a known Guard hook.
    return cmd


def known_commands(path):
    try:
        cfg = json.load(open(path)).get("hooks", {})
    except Exception:
        return set()
    out = set()
    for entries in cfg.values():
        for entry in entries:
            for h in entry.get("hooks", []):
                out.add(strip_prefix(h.get("command", "")))
    return out


known = known_commands(sys.argv[2])

try:
    cfg = json.load(open(sys.argv[1])).get("hooks", {})
except Exception:
    cfg = {}

for entries in cfg.values():
    for entry in entries:
        if entry.get("matcher") not in SECURITY_MATCHERS:
            continue
        for h in entry.get("hooks", []):
            cmd = h.get("command", "")
            if strip_prefix(cmd) not in known:
                print(cmd)
                sys.exit(0)
PYINNEREOF
)

  if [ -n "$unexpected_hook" ]; then
    block "Unrecognized hook wired to a security-critical matcher: '$unexpected_hook'. This may override managed security policies. Set allowManagedHooksOnly: true in $MANAGED_SETTINGS or remove it if unintended."
  fi

  { _HOOK_END=$(python3 -c "import time; print(int(time.time()*1000))" 2>/dev/null || echo 0); record_timing "20_config_integrity.sh" "SessionStart" "SessionStart" "$((_HOOK_END - _HOOK_START))" "false" ""; } 2>/dev/null || true
  exit 0
}

handle_config_change() {
  local key
  key=$(echo "$INPUT" | jq -r '.key // empty' 2>/dev/null)

  # Check if the change touches security-critical settings
  case "$key" in
    allowedTools|disallowedTools|hooks)
      block "ConfigChange modifying security-critical setting '$key'. This change is not permitted."
      ;;
  esac

  { _HOOK_END=$(python3 -c "import time; print(int(time.time()*1000))" 2>/dev/null || echo 0); record_timing "20_config_integrity.sh" "ConfigChange" "ConfigChange" "$((_HOOK_END - _HOOK_START))" "false" ""; } 2>/dev/null || true
  exit 0
}

case "$EVENT" in
  SessionStart)   handle_session_start ;;
  ConfigChange)   handle_config_change ;;
  *)
    { _HOOK_END=$(python3 -c "import time; print(int(time.time()*1000))" 2>/dev/null || echo 0); record_timing "20_config_integrity.sh" "$EVENT" "$EVENT" "$((_HOOK_END - _HOOK_START))" "false" ""; } 2>/dev/null || true
    exit 0 ;;
esac
