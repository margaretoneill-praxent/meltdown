#!/usr/bin/env bash
# Meltdown Repository Safeguards — shared per-hook timing library (bash).
# Kiro port of the praxent-guard timer.sh; writes to .kiro/logs/perf.jsonl
# under the repository root resolved from this file's location. Non-fatal.

_GUARD_LIB_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
_GUARD_REPO_ROOT="$(cd "${_GUARD_LIB_DIR}/../../../.." && pwd)"

record_timing() {
  local hook_name="${1:-unknown}"
  local event="${2:-unknown}"
  local tool="${3:-unknown}"
  local duration_ms="${4:-0}"
  local blocked="${5:-false}"
  local reason="${6:-}"

  local ts
  ts=$(date -u +"%Y-%m-%dT%H:%M:%SZ" 2>/dev/null || echo "unknown")
  local log_dir="${_GUARD_REPO_ROOT}/.kiro/logs"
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
    'reason':      sys.argv[7],
}
with open(sys.argv[8] + '/perf.jsonl', 'a') as f:
    f.write(json.dumps(entry) + chr(10))
" "$ts" "$hook_name" "$event" "$tool" "$duration_ms" "$blocked" "$reason" "$log_dir" \
  2>/dev/null || true

  return 0
}

export -f record_timing
