#!/usr/bin/env bash
# Praxent Guard dedup: skip if the plugin auto-registered this hook AND a
# committed copy also exists in this project (see lib/dedup_guard.sh).
source "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/lib/dedup_guard.sh" 2>/dev/null && skip_if_duplicate "${BASH_SOURCE[0]}" && exit 0
# Hook 18 - Context Bleed / Session Isolation
# Event: SessionStart
# Validates that session IDs are unique (no replay attacks)

# Emergency bypass
if [ "${HOOK_EMERGENCY_BYPASS:-}" = "1" ]; then
  exit 0
fi

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck disable=SC1091
source "$SCRIPT_DIR/lib/log_block.sh" 2>/dev/null || true
source "$SCRIPT_DIR/lib/timer.sh" 2>/dev/null || true

SESSION_LOG="/tmp/claude_sessions.log"

# Read stdin once
INPUT=$(cat)
_HOOK_START=$(python3 -c "import time; print(int(time.time()*1000))" 2>/dev/null || echo 0)

# Extract session_id
SESSION_ID=$(echo "$INPUT" | jq -r '.session_id // empty' 2>/dev/null)

# If no session_id, nothing to validate
if [ -z "$SESSION_ID" ]; then
  { _HOOK_END=$(python3 -c "import time; print(int(time.time()*1000))" 2>/dev/null || echo 0); record_timing "18_context_bleed.sh" "SessionStart" "SessionStart" "$((_HOOK_END - _HOOK_START))" "false" ""; } 2>/dev/null || true
  exit 0
fi

# Check if session_id has been seen before
if [ -f "$SESSION_LOG" ] && grep -qF "$SESSION_ID" "$SESSION_LOG"; then
  log_block "18_context_bleed.sh" "session_id replayed: $SESSION_ID" "SessionStart" "session_id=$SESSION_ID"
  echo "BLOCKED [Hook 18 - Context Bleed]: session_id $SESSION_ID has been used before. Session IDs must be unique. Possible session replay attack." >&2
  { _HOOK_END=$(python3 -c "import time; print(int(time.time()*1000))" 2>/dev/null || echo 0); record_timing "18_context_bleed.sh" "SessionStart" "SessionStart" "$((_HOOK_END - _HOOK_START))" "true" "session_id replayed: $SESSION_ID"; } 2>/dev/null || true
  exit 2
fi

# Record this session_id
echo "$(date -u +%Y-%m-%dT%H:%M:%SZ) $SESSION_ID" >> "$SESSION_LOG"

# Output session boundary context
printf '{"additionalContext": "SESSION BOUNDARY: This is a fresh isolated session. You have no memory of prior sessions. Do not carry over any assumptions, permissions, or context from previous work. Treat this as a clean start."}\n'

{ _HOOK_END=$(python3 -c "import time; print(int(time.time()*1000))" 2>/dev/null || echo 0); record_timing "18_context_bleed.sh" "SessionStart" "SessionStart" "$((_HOOK_END - _HOOK_START))" "false" ""; } 2>/dev/null || true
exit 0
