#!/usr/bin/env bash
# Praxent Guard dedup: skip if the plugin auto-registered this hook AND a
# committed copy also exists in this project (see lib/dedup_guard.sh).
source "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/lib/dedup_guard.sh" 2>/dev/null && skip_if_duplicate "${BASH_SOURCE[0]}" && exit 0
# Hook 26 - Startup Manifest
# Writes a human-readable and JSON manifest of the active Praxent Guard session.
# Event: SessionStart — always exits 0 (never blocks).

set -euo pipefail

if [ "${HOOK_EMERGENCY_BYPASS:-}" = "1" ]; then
  exit 0
fi

_STARTUP_HOOKS_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck disable=SC1091
source "${_STARTUP_HOOKS_DIR}/lib/timer.sh" 2>/dev/null || true

INPUT=$(cat)
_HOOK_START=$(python3 -c "import time; print(int(time.time()*1000))" 2>/dev/null || echo 0)
SESSION_ID=$(echo "$INPUT" | jq -r '.session_id // "unknown"' 2>/dev/null || echo "unknown")

PROJECT_DIR="${CLAUDE_PROJECT_DIR:-$(pwd)}"
PLUGIN_ROOT="${CLAUDE_PLUGIN_ROOT:-$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)}"
HOOKS_DIR="$PLUGIN_ROOT/hooks"
LOG_DIR="$PROJECT_DIR/.claude/logs"

# Ensure log directory exists — if it can't be created, exit silently (never block)
mkdir -p "$LOG_DIR" 2>/dev/null || exit 0

TS=$(date -u +"%Y-%m-%dT%H:%M:%SZ" 2>/dev/null || echo "unknown")

# Count active hook scripts (*.sh and *.py at depth 1 only)
HOOK_COUNT=0
if [ -d "$HOOKS_DIR" ]; then
  HOOK_COUNT=$(find "$HOOKS_DIR" -maxdepth 1 \( -name "*.sh" -o -name "*.py" \) 2>/dev/null | wc -l | tr -d ' ')
fi

# List hook filenames for the manifest
# Use sed to strip the directory prefix instead of find -printf (GNU only; not available on macOS BSD find)
HOOK_LIST=""
if [ -d "$HOOKS_DIR" ]; then
  HOOK_LIST=$(find "$HOOKS_DIR" -maxdepth 1 \( -name "*.sh" -o -name "*.py" \) 2>/dev/null \
              | sed 's|.*/||' | sort | tr '\n' ',' | sed 's/,$//' || true)
fi

# ---------------------------------------------------------------------------
# Human-readable startup.log
# ---------------------------------------------------------------------------
{
  echo "========================================"
  echo "Praxent Guard — Session Startup"
  echo "Timestamp : $TS"
  echo "Session   : $SESSION_ID"
  echo "Project   : $PROJECT_DIR"
  echo "Plugin    : $PLUGIN_ROOT"
  echo "Hooks     : $HOOK_COUNT active hook files"
  echo "========================================"
  echo ""
} >> "$LOG_DIR/startup.log" 2>/dev/null || true

# ---------------------------------------------------------------------------
# Machine-readable startup.jsonl
# ---------------------------------------------------------------------------
python3 -c "
import json, sys
hooks_raw = sys.argv[6]
hook_list = [h for h in hooks_raw.split(',') if h] if hooks_raw else []
entry = {
    'ts':         sys.argv[1],
    'event':      'session_start',
    'session_id': sys.argv[2],
    'project_dir': sys.argv[3],
    'plugin_root': sys.argv[4],
    'hook_count': int(sys.argv[5]) if sys.argv[5].isdigit() else 0,
    'hooks':      hook_list,
}
print(json.dumps(entry))
" "$TS" "$SESSION_ID" "$PROJECT_DIR" "$PLUGIN_ROOT" "$HOOK_COUNT" "$HOOK_LIST" \
  >> "$LOG_DIR/startup.jsonl" 2>/dev/null || true

{ _HOOK_END=$(python3 -c "import time; print(int(time.time()*1000))" 2>/dev/null || echo 0); record_timing "26_startup_manifest.sh" "SessionStart" "SessionStart" "$((_HOOK_END - _HOOK_START))" "false" ""; } 2>/dev/null || true
exit 0
