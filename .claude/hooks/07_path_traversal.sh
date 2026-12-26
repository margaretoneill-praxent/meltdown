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

# Fall back to pwd if CLAUDE_PROJECT_DIR not set (development/testing)
PROJECT_DIR="${CLAUDE_PROJECT_DIR:-$(pwd)}"

INPUT=$(cat)
_HOOK_START=$(python3 -c "import time; print(int(time.time()*1000))" 2>/dev/null || echo 0)
FILE_PATH=$(echo "$INPUT" | jq -r '.tool_input.file_path // empty' 2>/dev/null)
COMMAND=$(echo "$INPUT" | jq -r '.tool_input.command // empty' 2>/dev/null)

block() {
  log_block "Hook 7 - Path Traversal" "$1 resolves outside project root or targets a protected system path" "File/Bash" "${FILE_PATH:-${COMMAND:-$1}}"
  echo "BLOCKED [Hook 7 - Path Traversal]: $1 resolves outside project root or targets a protected system path" >&2
  { _HOOK_END=$(python3 -c "import time; print(int(time.time()*1000))" 2>/dev/null || echo 0); record_timing "07_path_traversal.sh" "PreToolUse" "PreToolUse" "$((_HOOK_END - _HOOK_START))" "true" "$1 resolves outside project root or targets a protected system path"; } 2>/dev/null || true
  exit 2
}

PROTECTED_PREFIXES=("/etc/" "/var/" "/proc/" "/sys/" "/boot/" "/usr/local/bin/" "/usr/bin/" "/bin/" "/sbin/")

is_protected_system_path() {
  local path="$1"
  for prefix in "${PROTECTED_PREFIXES[@]}"; do
    case "$path" in
      "$prefix"*|"$prefix")
        return 0
        ;;
    esac
  done
  return 1
}

check_file_path() {
  local raw_path="$1"

  # Check raw path for ..
  if echo "$raw_path" | grep -qF '..'; then
    local resolved
    resolved=$(python3 -c "import os,sys; print(os.path.realpath(os.path.join('$PROJECT_DIR', sys.argv[1])))" "$raw_path" 2>/dev/null || echo "$raw_path")
    case "$resolved" in
      "$PROJECT_DIR"/*|"$PROJECT_DIR")
        ;;
      *)
        block "$raw_path"
        ;;
    esac
  fi

  # Check for absolute paths outside project
  case "$raw_path" in
    /*)
      if is_protected_system_path "$raw_path"; then
        block "$raw_path"
      fi
      # Check if absolute path is within project
      case "$raw_path" in
        "$PROJECT_DIR"/*|"$PROJECT_DIR")
          ;;
        *)
          block "$raw_path"
          ;;
      esac
      ;;
  esac

  # Symlink resolution for relative paths
  local full_path="$PROJECT_DIR/$raw_path"
  if [ -L "$full_path" ] || [ -e "$full_path" ]; then
    local resolved
    resolved=$(python3 -c "import os,sys; print(os.path.realpath(sys.argv[1]))" "$full_path" 2>/dev/null || echo "$full_path")
    case "$resolved" in
      "$PROJECT_DIR"/*|"$PROJECT_DIR")
        ;;
      *)
        block "$raw_path (symlink target)"
        ;;
    esac
  fi
}

if [ -n "$FILE_PATH" ]; then
  check_file_path "$FILE_PATH"
fi

if [ -n "$COMMAND" ]; then
  # Block reads from protected system paths
  for prefix in "${PROTECTED_PREFIXES[@]}"; do
    if echo "$COMMAND" | grep -qE "(^|[[:space:]]|['\"]|>|<|>>)${prefix//\//\\/}"; then
      block "command accessing $prefix"
    fi
  done

  # Block writes outside project using > or >> redirect
  while IFS= read -r segment; do
    dest=$(echo "$segment" | grep -oE '>+[[:space:]]*[^|;&[:space:]]+' 2>/dev/null | sed 's/>>*[[:space:]]*//' | head -1 || true)
    if [ -n "$dest" ]; then
      case "$dest" in
        # Common discard/passthrough targets, not real file writes — the
        # standard "silence this command" idiom (>/dev/null 2>&1) has no
        # bearing on path traversal and shouldn't be treated as one.
        /dev/null|/dev/stdout|/dev/stderr|/dev/tty|/dev/fd/*)
          ;;
        /*)
          case "$dest" in
            "$PROJECT_DIR"/*|"$PROJECT_DIR")
              ;;
            *)
              block "write redirect to $dest outside project"
              ;;
          esac
          ;;
      esac
    fi
  done <<< "$COMMAND"
fi

{ _HOOK_END=$(python3 -c "import time; print(int(time.time()*1000))" 2>/dev/null || echo 0); record_timing "07_path_traversal.sh" "PreToolUse" "PreToolUse" "$((_HOOK_END - _HOOK_START))" "false" ""; } 2>/dev/null || true
exit 0
