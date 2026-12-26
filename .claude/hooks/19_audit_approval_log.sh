#!/usr/bin/env bash
# Praxent Guard dedup: skip if the plugin auto-registered this hook AND a
# committed copy also exists in this project (see lib/dedup_guard.sh).
source "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/lib/dedup_guard.sh" 2>/dev/null && skip_if_duplicate "${BASH_SOURCE[0]}" && exit 0
set -euo pipefail

if [ "${HOOK_EMERGENCY_BYPASS:-}" = "1" ]; then
  echo "BYPASS: $(basename "$0") skipped via HOOK_EMERGENCY_BYPASS" >&2
  exit 0
fi

_AUDIT_APPR_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck disable=SC1091
source "${_AUDIT_APPR_DIR}/lib/timer.sh" 2>/dev/null || true

INPUT=$(cat)
_HOOK_START=$(python3 -c "import time; print(int(time.time()*1000))" 2>/dev/null || echo 0)
APPROVED_TICKET="${APPROVED_TICKET:-}"

# If no ticket, nothing to log
if [ -z "$APPROVED_TICKET" ]; then
  { _HOOK_END=$(python3 -c "import time; print(int(time.time()*1000))" 2>/dev/null || echo 0); record_timing "19_audit_approval_log.sh" "PreToolUse" "PreToolUse" "$((_HOOK_END - _HOOK_START))" "false" ""; } 2>/dev/null || true
  exit 0
fi

COMMAND=$(echo "$INPUT" | jq -r '.tool_input.command // empty' 2>/dev/null)
TOOL_NAME=$(echo "$INPUT" | jq -r '.tool_name // empty' 2>/dev/null)
TOOL_USE_ID=$(echo "$INPUT" | jq -r '.tool_use_id // empty' 2>/dev/null)
SESSION_ID=$(echo "$INPUT" | jq -r '.session_id // empty' 2>/dev/null)
FILE_PATH=$(echo "$INPUT" | jq -r '.tool_input.file_path // empty' 2>/dev/null)

COMBINED="${COMMAND} ${FILE_PATH}"

# Check if command contains production indicator
has_prod() {
  local text="$1"
  echo "$text" | grep -qiE '(PROD_|_PROD[^A-Z]|prod-|\.production|production\.|k8s/prod|k8s/live|LIVE_|_LIVE[^A-Z]|live-|://[^[:space:]]*(prod|live)|/prod/|/live/)'
}

if ! has_prod "$COMBINED"; then
  exit 0
fi

# Determine log directory
PROJECT_DIR="${CLAUDE_PROJECT_DIR:-$(pwd)}"
LOGS_DIR="$PROJECT_DIR/.claude/logs"

if [ ! -d "$LOGS_DIR" ]; then
  mkdir -p "$LOGS_DIR" 2>/dev/null || {
    echo "BLOCKED [Hook 19 - Audit Approval]: Cannot create logs directory '$LOGS_DIR'" >&2
    exit 2
  }
fi

APPROVALS_LOG="$LOGS_DIR/approvals.log"
TIMESTAMP=$(date -u +%Y-%m-%dT%H:%M:%SZ)
COMMAND_PREVIEW=$(printf '%s' "${COMBINED:0:100}" | tr '"' ' ')

# Build JSON record
RECORD=$(python3 -c "
import json, sys
rec = {
  'ts': '$TIMESTAMP',
  'ticket_id': '$APPROVED_TICKET',
  'tool_name': '$TOOL_NAME',
  'tool_use_id': '$TOOL_USE_ID',
  'session_id': '$SESSION_ID',
  'command_preview': $(printf '%s' "$COMMAND_PREVIEW" | python3 -c 'import json,sys; print(json.dumps(sys.stdin.read()))')
}
print(json.dumps(rec))
")

# Atomic append via temp file
TMP_LOG=$(mktemp)
echo "$RECORD" >> "$TMP_LOG"
cat "$TMP_LOG" >> "$APPROVALS_LOG" 2>/dev/null || {
  rm -f "$TMP_LOG"
  echo "BLOCKED [Hook 19 - Audit Approval]: Cannot write to approvals log '$APPROVALS_LOG'" >&2
  exit 2
}
rm -f "$TMP_LOG"

echo "APPROVED [Hook 19]: Ticket $APPROVED_TICKET — production access logged to $APPROVALS_LOG" >&2
{ _HOOK_END=$(python3 -c "import time; print(int(time.time()*1000))" 2>/dev/null || echo 0); record_timing "19_audit_approval_log.sh" "PreToolUse" "PreToolUse" "$((_HOOK_END - _HOOK_START))" "false" ""; } 2>/dev/null || true
exit 0
