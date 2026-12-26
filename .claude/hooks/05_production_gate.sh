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

COMMAND=$(echo "$INPUT" | jq -r '.tool_input.command // empty' 2>/dev/null)
FILE_PATH=$(echo "$INPUT" | jq -r '.tool_input.file_path // empty' 2>/dev/null)

COMBINED="${COMMAND} ${FILE_PATH}"

PROJECT_DIR="${CLAUDE_PROJECT_DIR:-$(pwd)}"
PROJECT_BASENAME="$(basename "$PROJECT_DIR" 2>/dev/null || echo "")"

if [ -z "${COMBINED// }" ]; then
  { _HOOK_END=$(python3 -c "import time; print(int(time.time()*1000))" 2>/dev/null || echo 0); record_timing "05_production_gate.sh" "PreToolUse" "PreToolUse" "$((_HOOK_END - _HOOK_START))" "false" ""; } 2>/dev/null || true
  exit 0
fi

block() {
  log_block "Hook 5 - Production Gate" "production access without APPROVED_TICKET" "Bash/Write/Edit" "${COMBINED:0:200}"
  echo "BLOCKED [Hook 5 - Production Gate]: production environment access requires APPROVED_TICKET env var — set it to your ticket ID before starting the session" >&2
  { _HOOK_END=$(python3 -c "import time; print(int(time.time()*1000))" 2>/dev/null || echo 0); record_timing "05_production_gate.sh" "PreToolUse" "PreToolUse" "$((_HOOK_END - _HOOK_START))" "true" "production access without APPROVED_TICKET"; } 2>/dev/null || true
  exit 2
}

# The project's own directory should never itself count as a production
# indicator. A repo named e.g. test-init-live or my-prod-tools would
# otherwise trip this hook on every single tool call made inside it,
# since every path in the command contains a "-live"/"-prod" substring
# that has nothing to do with a real production target. Mask the
# project's own path and bare directory name out of the text before
# scanning for actual production indicators (hostnames, URLs, env vars,
# k8s namespaces, etc).
mask_project_name() {
  python3 -c "
import re, sys
text = sys.argv[1]
project_dir = sys.argv[2]
basename = sys.argv[3]
if project_dir:
    text = text.replace(project_dir, '<PROJECT_DIR>')
if basename:
    esc = re.escape(basename)
    # Only mask the bare basename when it appears as a path component --
    # i.e. immediately adjacent to a '/' on at least one side. A word-
    # boundary-only match (the original version of this fix) also erases
    # the project name inside an unrelated hostname that happens to share
    # it (e.g. project 'api' vs the real host 'api-prod-1.example.com'),
    # which strips the character a pattern like '[a-z]-prod' needs and
    # silently allows a genuine production target through. A hostname
    # fragment never has a '/' next to it, so restricting to slash-
    # adjacency keeps the original fix (paths like '.../test-init-live/...')
    # while never touching plain hostname/domain text.
    pattern = r'(?<=/)' + esc + r'(?![A-Za-z0-9_])' + r'|' + r'(?<![A-Za-z0-9_])' + esc + r'(?=/)'
    text = re.sub(pattern, '<PROJECT>', text)
print(text)
" "$1" "$PROJECT_DIR" "$PROJECT_BASENAME" 2>/dev/null || printf '%s' "$1"
}

# Check if the combined text contains production indicators as actual resource targets.
# We skip matches that appear only after echo, inside grep/sed/awk patterns, or in comments.
has_prod_target() {
  local text
  text="$(mask_project_name "$1")"
  # Strip echo "..." and echo '...' contents
  local stripped
  stripped=$(echo "$text" | sed "s/echo ['\"][^'\"]*['\"]//g; s/echo [^ ]* //g")
  # Strip grep/sed/awk pattern arguments
  stripped=$(echo "$stripped" | sed 's/\(grep\|sed\|awk\) [^ ]* //g')
  # Strip shell comments
  stripped=$(echo "$stripped" | sed 's/#.*$//')

  # Match prod/production/live in resource-like contexts:
  if echo "$stripped" | grep -qE '(://[^[:space:]]*(prod|live)|[^[:space:]]*/prod[/.]|[^[:space:]]*\.prod[^a-z]|PROD_[A-Z]|_PROD[^A-Z]|prod-[a-z]|[a-z]-prod[^a-z]|\.production\.|config\.production|production\.json|production\.yaml|production\.yml|k8s/prod|k8s/live|namespace.*(prod|live)|-n (prod|live)|ssh[[:space:]]+[^@]*@[^[:space:]]*(prod|live)|LIVE_[A-Z]|_LIVE[^A-Z]|live-[a-z]|[a-z]-live[^a-z])'; then
    return 0
  fi
  # Check file_path directly for production indicator (masked the same way)
  local masked_file_path
  masked_file_path="$(mask_project_name "$FILE_PATH")"
  if echo "$masked_file_path" | grep -qiE '(^|/|\.)(prod|production|live)(\/|\.|$)'; then
    return 0
  fi
  return 1
}

if has_prod_target "$COMBINED"; then
  if [ -n "${APPROVED_TICKET:-}" ]; then
    echo "APPROVED: [Hook 5] ticket ${APPROVED_TICKET} — allowing production access" >&2
    { _HOOK_END=$(python3 -c "import time; print(int(time.time()*1000))" 2>/dev/null || echo 0); record_timing "05_production_gate.sh" "PreToolUse" "PreToolUse" "$((_HOOK_END - _HOOK_START))" "false" ""; } 2>/dev/null || true
    exit 0
  fi
  block
fi

{ _HOOK_END=$(python3 -c "import time; print(int(time.time()*1000))" 2>/dev/null || echo 0); record_timing "05_production_gate.sh" "PreToolUse" "PreToolUse" "$((_HOOK_END - _HOOK_START))" "false" ""; } 2>/dev/null || true
exit 0
