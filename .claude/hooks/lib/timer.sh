#!/usr/bin/env bash
# Praxent Guard — shared per-hook timing library (bash).
# Source this file after log_block.sh; call record_timing before every exit.
# Failures are always non-fatal.

record_timing() {
  local hook_name="${1:-unknown}"
  local event="${2:-unknown}"
  local tool="${3:-unknown}"
  local duration_ms="${4:-0}"
  local blocked="${5:-false}"
  local reason="${6:-}"

  local ts
  ts=$(date -u +"%Y-%m-%dT%H:%M:%SZ" 2>/dev/null || echo "unknown")
  local log_dir="${CLAUDE_PROJECT_DIR:-$(pwd)}/.claude/logs"
  mkdir -p "$log_dir" 2>/dev/null || return 0

  python3 -c "
import json, sys
entry = {
    'ts':          sys.argv[1],
    'hook':        sys.argv[2],
    'event':       sys.argv[3],
    'tool':        sys.argv[4],
    'duration_ms': float(sys.argv[5]) if sys.argv[5].replace('.','',1).isdigit() else 0,
    'blocked':     sys.argv[6].lower() == 'true',
    # Kept regardless of 'blocked', matching timer.py — the shell and Python
    # halves of this library must write identically shaped entries.
    'reason':      sys.argv[7],
}
with open(sys.argv[8] + '/perf.jsonl', 'a') as f:
    f.write(json.dumps(entry) + chr(10))
" "$ts" "$hook_name" "$event" "$tool" "$duration_ms" "$blocked" "$reason" "$log_dir" \
  2>/dev/null || true

  return 0
}

export -f record_timing
