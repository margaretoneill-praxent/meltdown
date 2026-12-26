#!/usr/bin/env bash
# Praxent Guard — shared block-event logging library
# Source this file in bash hooks; then call log_block before every exit 2.
# Failures are always non-fatal: logging must never prevent a security block.

log_block() {
  local hook_name="${1:-unknown}"
  local reason="${2:-unknown}"
  local tool="${3:-unknown}"
  local input_str="${4:-}"

  local ts
  ts=$(date -u +"%Y-%m-%dT%H:%M:%SZ" 2>/dev/null || echo "unknown")

  local log_dir="${CLAUDE_PROJECT_DIR:-$(pwd)}/.claude/logs"
  mkdir -p "$log_dir" 2>/dev/null || return 0

  # Human-readable entry (truncate input to 200 chars)
  local short_input="${input_str:0:200}"
  printf '[%s] BLOCKED\n  Hook    : %s\n  Tool    : %s\n  Reason  : %s\n  Input   : %s\n\n' \
    "$ts" "$hook_name" "$tool" "$reason" "$short_input" \
    >> "$log_dir/blocks.log" 2>/dev/null || true

  # JSON entry — use python3 for correct escaping of special characters
  python3 -c "
import json, sys
entry = {
    'ts':     sys.argv[1],
    'event':  'blocked',
    'hook':   sys.argv[2],
    'tool':   sys.argv[3],
    'reason': sys.argv[4],
    'input':  sys.argv[5][:200],
}
print(json.dumps(entry))
" "$ts" "$hook_name" "$tool" "$reason" "$input_str" \
    >> "$log_dir/blocks.jsonl" 2>/dev/null || true

  return 0
}

export -f log_block
