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
FILE_PATH=$(echo "$INPUT" | jq -r '.tool_input.file_path // empty' 2>/dev/null)

if [ -z "$FILE_PATH" ]; then
  { _HOOK_END=$(python3 -c "import time; print(int(time.time()*1000))" 2>/dev/null || echo 0); record_timing "04_sensitive_file_access.sh" "PreToolUse" "File" "$((_HOOK_END - _HOOK_START))" "false" ""; } 2>/dev/null || true
  exit 0
fi

# Expand tilde to $HOME
FILE_PATH="${FILE_PATH/#\~/$HOME}"

block() {
  log_block "Hook 4 - Sensitive File Access" "access to $FILE_PATH is not permitted" "Read/Write/Edit" "$FILE_PATH"
  echo "BLOCKED [Hook 4 - Sensitive File Access]: access to $FILE_PATH is not permitted" >&2
  { _HOOK_END=$(python3 -c "import time; print(int(time.time()*1000))" 2>/dev/null || echo 0); record_timing "04_sensitive_file_access.sh" "PreToolUse" "File" "$((_HOOK_END - _HOOK_START))" "true" "access to $FILE_PATH is not permitted"; } 2>/dev/null || true
  exit 2
}

BASENAME=$(basename "$FILE_PATH")
DIRNAME=$(dirname "$FILE_PATH")

# Block .env.example explicitly allows (ends with .example)
case "$BASENAME" in
  .env.example)
    { _HOOK_END=$(python3 -c "import time; print(int(time.time()*1000))" 2>/dev/null || echo 0); record_timing "04_sensitive_file_access.sh" "PreToolUse" "File" "$((_HOOK_END - _HOOK_START))" "false" ""; } 2>/dev/null || true
    exit 0
    ;;
esac

# Block filename exactly .env
if [ "$BASENAME" = ".env" ]; then
  block
fi

# Block .env.* (starts with .env.)
case "$BASENAME" in
  .env.*)
    block
    ;;
esac

# Block *.env (ends with .env extension)
case "$BASENAME" in
  *.env)
    block
    ;;
esac

# Block SSH keys
case "$FILE_PATH" in
  "$HOME"/.ssh/*|/home/*/.ssh/*)
    block
    ;;
esac

# Block AWS credentials
case "$FILE_PATH" in
  "$HOME"/.aws/*|/home/*/.aws/*)
    block
    ;;
esac

# Block GPG keys
case "$FILE_PATH" in
  "$HOME"/.gnupg/*|/home/*/.gnupg/*)
    block
    ;;
esac

# Block by extension: .pem .key .p12 .pfx .crt
case "$BASENAME" in
  *.pem|*.key|*.p12|*.pfx|*.crt)
    block
    ;;
esac

# Block path traversal (..) that resolves to sensitive locations
case "$FILE_PATH" in
  *..*)
    RESOLVED=$(python3 -c "import os,sys; print(os.path.abspath(sys.argv[1]))" "$FILE_PATH" 2>/dev/null || echo "$FILE_PATH")
    RESOLVED_BASE=$(basename "$RESOLVED")
    # Re-check the resolved path
    case "$RESOLVED" in
      "$HOME"/.ssh/*|"$HOME"/.aws/*|"$HOME"/.gnupg/*)
        block
        ;;
    esac
    case "$RESOLVED_BASE" in
      .env|.env.*|*.env|*.pem|*.key|*.p12|*.pfx|*.crt)
        block
        ;;
    esac
    ;;
esac

{ _HOOK_END=$(python3 -c "import time; print(int(time.time()*1000))" 2>/dev/null || echo 0); record_timing "04_sensitive_file_access.sh" "PreToolUse" "File" "$((_HOOK_END - _HOOK_START))" "false" ""; } 2>/dev/null || true
exit 0
