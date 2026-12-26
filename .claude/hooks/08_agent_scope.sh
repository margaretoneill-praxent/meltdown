#!/usr/bin/env bash
# Praxent Guard dedup: skip if the plugin auto-registered this hook AND a
# committed copy also exists in this project (see lib/dedup_guard.sh).
source "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/lib/dedup_guard.sh" 2>/dev/null && skip_if_duplicate "${BASH_SOURCE[0]}" && exit 0
set -euo pipefail

if [ "${HOOK_EMERGENCY_BYPASS:-}" = "1" ]; then
  echo "BYPASS: $(basename "$0") skipped via HOOK_EMERGENCY_BYPASS" >&2
  exit 0
fi

_HOOKS_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck disable=SC1091
source "${_HOOKS_DIR}/lib/log_block.sh" 2>/dev/null || true
source "${_HOOKS_DIR}/lib/timer.sh" 2>/dev/null || true

INPUT=$(cat)
_HOOK_START=$(python3 -c "import time; print(int(time.time()*1000))" 2>/dev/null || echo 0)
EVENT=$(echo "$INPUT" | jq -r '.hook_event_name // empty' 2>/dev/null)

block() {
  log_block "Hook 8 - Agent Scope" "$1" "${EVENT:-unknown}" "${INPUT:0:200}"
  echo "BLOCKED [Hook 8 - Agent Scope]: $1" >&2
  { _HOOK_END=$(python3 -c "import time; print(int(time.time()*1000))" 2>/dev/null || echo 0); record_timing "08_agent_scope.sh" "$EVENT" "$EVENT" "$((_HOOK_END - _HOOK_START))" "true" "$1"; } 2>/dev/null || true
  exit 2
}

handle_session_start() {
  local project_dir="${CLAUDE_PROJECT_DIR:-$(pwd)}"
  local settings_file="$project_dir/.claude/settings.json"
  local managed_file="$project_dir/.claude/managed-settings.json"

  # Also check the plugin's managed-settings.json
  local guard_managed
  local _plugin_root="${CLAUDE_PLUGIN_ROOT:-$(cd "$(dirname "$0")/.." && pwd)}"
  guard_managed="$_plugin_root/config/managed-settings.json"

  for settings in "$settings_file" "$managed_file" "$guard_managed"; do
    if [ -f "$settings" ]; then
      local perm_mode
      perm_mode=$(jq -r '.permissionMode // .permissions.permissionMode // empty' "$settings" 2>/dev/null || echo "")
      if [ "$perm_mode" = "bypassPermissions" ]; then
        block "permissionMode is set to bypassPermissions in $settings — this disables all security hooks"
      fi
    fi
  done

  # Check allowManagedHooksOnly in managed settings
  for mf in "$managed_file" "$guard_managed"; do
    if [ -f "$mf" ]; then
      local allow_managed
      allow_managed=$(jq -r '.allowManagedHooksOnly // empty' "$mf" 2>/dev/null || echo "")
      if [ "$allow_managed" = "false" ]; then
        block "allowManagedHooksOnly is set to false in $mf — managed security hooks may be bypassed"
      fi
    fi
  done
}

handle_config_change() {
  local perm_mode
  perm_mode=$(echo "$INPUT" | jq -r '.value // .permissionMode // empty' 2>/dev/null || echo "")
  if [ "$perm_mode" = "bypassPermissions" ]; then
    block "configuration change sets permissionMode to bypassPermissions"
  fi
  # Also check if the key being changed is permissionMode
  local key
  key=$(echo "$INPUT" | jq -r '.key // empty' 2>/dev/null || echo "")
  if [ "$key" = "permissionMode" ]; then
    local val
    val=$(echo "$INPUT" | jq -r '.value // empty' 2>/dev/null || echo "")
    if [ "$val" = "bypassPermissions" ]; then
      block "configuration change sets permissionMode to bypassPermissions"
    fi
  fi
}

handle_pre_tool_use() {
  local tool_name
  tool_name=$(echo "$INPUT" | jq -r '.tool_name // empty' 2>/dev/null || echo "")
  if [ "$tool_name" = "Agent" ]; then
    local agent_id
    agent_id=$(echo "$INPUT" | jq -r '.agent_id // empty' 2>/dev/null || echo "")
    if [ -n "$agent_id" ]; then
      block "subagent (agent_id=$agent_id) attempted to spawn a nested agent — recursive subagent chains are not permitted"
    fi
  fi
}

case "$EVENT" in
  SessionStart)
    handle_session_start
    ;;
  ConfigChange)
    handle_config_change
    ;;
  PreToolUse)
    handle_pre_tool_use
    ;;
esac

{ _HOOK_END=$(python3 -c "import time; print(int(time.time()*1000))" 2>/dev/null || echo 0); record_timing "08_agent_scope.sh" "$EVENT" "$EVENT" "$((_HOOK_END - _HOOK_START))" "false" ""; } 2>/dev/null || true
exit 0
