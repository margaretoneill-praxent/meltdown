#!/usr/bin/env bash
# Praxent Guard dedup: skip if the plugin auto-registered this hook AND a
# committed copy also exists in this project (see lib/dedup_guard.sh).
source "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/lib/dedup_guard.sh" 2>/dev/null && skip_if_duplicate "${BASH_SOURCE[0]}" && exit 0
set -euo pipefail

if [ "${HOOK_EMERGENCY_BYPASS:-}" = "1" ]; then
  echo "BYPASS: $(basename "$0") skipped via HOOK_EMERGENCY_BYPASS" >&2
  exit 0
fi

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PLUGIN_ROOT="${CLAUDE_PLUGIN_ROOT:-$(cd "$(dirname "$0")/.." && pwd)}"
ALLOWLIST_FILE="${MCP_ALLOWLIST_FILE:-$PLUGIN_ROOT/config/approved_mcp_servers.txt}"
# shellcheck disable=SC1091
source "${SCRIPT_DIR}/lib/log_block.sh" 2>/dev/null || true
source "${SCRIPT_DIR}/lib/timer.sh" 2>/dev/null || true

INPUT=$(cat)
_HOOK_START=$(python3 -c "import time; print(int(time.time()*1000))" 2>/dev/null || echo 0)
TOOL_NAME=$(echo "$INPUT" | jq -r '.tool_name // empty' 2>/dev/null)

if [ -z "$TOOL_NAME" ]; then
  { _HOOK_END=$(python3 -c "import time; print(int(time.time()*1000))" 2>/dev/null || echo 0); record_timing "09_mcp_allowlist.sh" "PreToolUse" "$TOOL_NAME" "$((_HOOK_END - _HOOK_START))" "false" ""; } 2>/dev/null || true
  exit 0
fi

# Parse server name from mcp__<servername>__<toolname>
# [^_]* matches the server name (stops at first underscore, so __ separator terminates it)
# This correctly handles hyphenated server names like my-company-tools (hyphens ≠ underscores)
SERVER_NAME=$(echo "$TOOL_NAME" | sed 's/mcp__\([^_]*\)__.*/\1/')

if [ "$SERVER_NAME" = "$TOOL_NAME" ]; then
  # Pattern didn't match — not an mcp__ tool
  { _HOOK_END=$(python3 -c "import time; print(int(time.time()*1000))" 2>/dev/null || echo 0); record_timing "09_mcp_allowlist.sh" "PreToolUse" "$TOOL_NAME" "$((_HOOK_END - _HOOK_START))" "false" ""; } 2>/dev/null || true
  exit 0
fi

block() {
  log_block "Hook 9 - MCP Allowlist" "server '$SERVER_NAME' is not in the approved list" "$TOOL_NAME" "$TOOL_NAME"
  echo "BLOCKED [Hook 9 - MCP Allowlist]: server '$SERVER_NAME' is not in the approved list — add it to $ALLOWLIST_FILE" >&2
  { _HOOK_END=$(python3 -c "import time; print(int(time.time()*1000))" 2>/dev/null || echo 0); record_timing "09_mcp_allowlist.sh" "PreToolUse" "$TOOL_NAME" "$((_HOOK_END - _HOOK_START))" "true" "server '$SERVER_NAME' is not in the approved list"; } 2>/dev/null || true
  exit 2
}

# If allowlist file doesn't exist or is empty (excluding comments), block all
if [ ! -f "$ALLOWLIST_FILE" ]; then
  block
fi

APPROVED=$(grep -v '^\s*#' "$ALLOWLIST_FILE" | grep -v '^\s*$' || true)

if [ -z "$APPROVED" ]; then
  block
fi

# Check if server name is in approved list
if echo "$APPROVED" | grep -qxF "$SERVER_NAME"; then
  { _HOOK_END=$(python3 -c "import time; print(int(time.time()*1000))" 2>/dev/null || echo 0); record_timing "09_mcp_allowlist.sh" "PreToolUse" "$TOOL_NAME" "$((_HOOK_END - _HOOK_START))" "false" ""; } 2>/dev/null || true
  exit 0
fi

block
