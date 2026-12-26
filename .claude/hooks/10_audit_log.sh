#!/usr/bin/env bash
# Praxent Guard dedup: skip if the plugin auto-registered this hook AND a
# committed copy also exists in this project (see lib/dedup_guard.sh).
source "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/lib/dedup_guard.sh" 2>/dev/null && skip_if_duplicate "${BASH_SOURCE[0]}" && exit 0
set -euo pipefail

if [ "${HOOK_EMERGENCY_BYPASS:-}" = "1" ]; then
  echo "BYPASS: $(basename "$0") skipped via HOOK_EMERGENCY_BYPASS" >&2
  exit 0
fi

_AUDIT_HOOKS_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck disable=SC1091
source "${_AUDIT_HOOKS_DIR}/lib/timer.sh" 2>/dev/null || true

INPUT=$(cat)
_HOOK_START=$(python3 -c "import time; print(int(time.time()*1000))" 2>/dev/null || echo 0)

PROJECT_DIR="${CLAUDE_PROJECT_DIR:-$(pwd)}"
AUDIT_LOG_DIR="${AUDIT_LOG_DIR_OVERRIDE:-$PROJECT_DIR/.claude/logs}"
AUDIT_LOG_PATH="$AUDIT_LOG_DIR/audit.log"

# Ensure log directory exists
mkdir -p "$AUDIT_LOG_DIR" 2>/dev/null || {
  echo "BLOCKED [Hook 10 - Audit Log]: audit log is not writable — cannot proceed without audit trail" >&2
  exit 2
}

# Extract fields from stdin
SESSION_ID=$(echo "$INPUT" | jq -r '.session_id // "unknown"' 2>/dev/null || echo "unknown")
TOOL_NAME=$(echo "$INPUT" | jq -r '.tool_name // "unknown"' 2>/dev/null || echo "unknown")
TOOL_USE_ID=$(echo "$INPUT" | jq -r '.tool_use_id // "unknown"' 2>/dev/null || echo "unknown")
PERMISSION_MODE=$(echo "$INPUT" | jq -r '.permission_mode // "unknown"' 2>/dev/null || echo "unknown")
HOOK_EVENT=$(echo "$INPUT" | jq -r '.hook_event_name // "unknown"' 2>/dev/null || echo "unknown")
COMMAND=$(echo "$INPUT" | jq -r '.tool_input.command // empty' 2>/dev/null || echo "")

# Check if command targets the audit log (tamper protection)
if [ -n "$COMMAND" ]; then
  ESCAPED_LOG=$(echo "$AUDIT_LOG_PATH" | sed 's/[[\.*^$()+?{|]/\\&/g')
  if echo "$COMMAND" | grep -qE "(rm|truncate)\s.*$(echo "$AUDIT_LOG_PATH" | sed 's|/|\\/|g')"; then
    echo "BLOCKED [Hook 10 - Audit Log]: attempt to modify audit log detected" >&2
    exit 2
  fi
  # Check for write redirect to audit log
  if echo "$COMMAND" | grep -qE ">[>]?\s*$(echo "$AUDIT_LOG_PATH" | sed 's|/|\\/|g')"; then
    echo "BLOCKED [Hook 10 - Audit Log]: attempt to modify audit log detected" >&2
    exit 2
  fi
  # Also check against just the log filename in case of relative reference
  LOG_BASENAME=$(basename "$AUDIT_LOG_PATH")
  if echo "$COMMAND" | grep -qE "(rm|truncate|sed\s+-i)\s.*$LOG_BASENAME"; then
    echo "BLOCKED [Hook 10 - Audit Log]: attempt to modify audit log detected" >&2
    exit 2
  fi
fi

# Rate limiting
RATE_COUNT_FILE="/tmp/claude_rate_${SESSION_ID}.count"
RATE_WINDOW_FILE="/tmp/claude_rate_${SESSION_ID}.window"

NOW=$(date +%s)
WINDOW_START=0
CALL_COUNT=0

if [ -f "$RATE_WINDOW_FILE" ]; then
  WINDOW_START=$(cat "$RATE_WINDOW_FILE" 2>/dev/null || echo 0)
fi
if [ -f "$RATE_COUNT_FILE" ]; then
  CALL_COUNT=$(cat "$RATE_COUNT_FILE" 2>/dev/null || echo 0)
fi

ELAPSED=$(( NOW - WINDOW_START ))

if [ "$ELAPSED" -ge 60 ]; then
  # Reset window
  echo "$NOW" > "$RATE_WINDOW_FILE"
  echo "1" > "$RATE_COUNT_FILE"
  CALL_COUNT=1
else
  CALL_COUNT=$(( CALL_COUNT + 1 ))
  echo "$CALL_COUNT" > "$RATE_COUNT_FILE"
  if [ "$CALL_COUNT" -gt 30 ]; then
    echo "BLOCKED [Hook 10 - Audit Log]: rate limit exceeded — 30 tool calls per minute maximum. Possible injection loop detected." >&2
    { _HOOK_END=$(python3 -c "import time; print(int(time.time()*1000))" 2>/dev/null || echo 0); record_timing "10_audit_log.sh" "$HOOK_EVENT" "$TOOL_NAME" "$((_HOOK_END - _HOOK_START))" "true" "rate limit exceeded"; } 2>/dev/null || true
    exit 2
  fi
fi

# Build log entry and write atomically
TS=$(date -u +"%Y-%m-%dT%H:%M:%SZ" 2>/dev/null || date -u +"%Y-%m-%dT%H:%M:%SZ")
LOG_ENTRY=$(printf '{"ts":"%s","session_id":"%s","tool_name":"%s","tool_use_id":"%s","permission_mode":"%s","hook_event_name":"%s","decision":"pending"}\n' \
  "$TS" "$SESSION_ID" "$TOOL_NAME" "$TOOL_USE_ID" "$PERMISSION_MODE" "$HOOK_EVENT")

TMPLOG=$(mktemp "$AUDIT_LOG_DIR/.audit_tmp.XXXXXX") || {
  echo "BLOCKED [Hook 10 - Audit Log]: audit log is not writable — cannot proceed without audit trail" >&2
  exit 2
}

printf '%s\n' "$LOG_ENTRY" > "$TMPLOG" || {
  rm -f "$TMPLOG"
  echo "BLOCKED [Hook 10 - Audit Log]: audit log is not writable — cannot proceed without audit trail" >&2
  exit 2
}

# Append atomically using cat + mv approach (append to main log)
{
  flock -x 200
  cat "$TMPLOG" >> "$AUDIT_LOG_PATH"
} 200>"$AUDIT_LOG_DIR/.audit.lock" 2>/dev/null || {
  # flock may not be available on macOS — fall back to direct append
  cat "$TMPLOG" >> "$AUDIT_LOG_PATH" || {
    rm -f "$TMPLOG"
    echo "BLOCKED [Hook 10 - Audit Log]: audit log is not writable — cannot proceed without audit trail" >&2
    exit 2
  }
}

rm -f "$TMPLOG"

# Verify write succeeded
if [ ! -f "$AUDIT_LOG_PATH" ]; then
  echo "BLOCKED [Hook 10 - Audit Log]: audit log is not writable — cannot proceed without audit trail" >&2
  { _HOOK_END=$(python3 -c "import time; print(int(time.time()*1000))" 2>/dev/null || echo 0); record_timing "10_audit_log.sh" "$HOOK_EVENT" "$TOOL_NAME" "$((_HOOK_END - _HOOK_START))" "true" "audit log is not writable"; } 2>/dev/null || true
  exit 2
fi

{ _HOOK_END=$(python3 -c "import time; print(int(time.time()*1000))" 2>/dev/null || echo 0); record_timing "10_audit_log.sh" "$HOOK_EVENT" "$TOOL_NAME" "$((_HOOK_END - _HOOK_START))" "false" ""; } 2>/dev/null || true
exit 0
