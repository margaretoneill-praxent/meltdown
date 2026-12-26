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
COMMAND=$(echo "$INPUT" | jq -r '.tool_input.command // empty' 2>/dev/null || true)

if [ -z "$COMMAND" ]; then
  { _HOOK_END=$(python3 -c "import time; print(int(time.time()*1000))" 2>/dev/null || echo 0); record_timing "25_archive_exfil.sh" "PreToolUse" "Bash" "$((_HOOK_END - _HOOK_START))" "false" ""; } 2>/dev/null || true
  exit 0
fi

# Only intercept archiving commands
if ! echo "$COMMAND" | grep -qE '\b(tar|zip|gzip|bzip2|xz|7z|rar|rsync)\b'; then
  { _HOOK_END=$(python3 -c "import time; print(int(time.time()*1000))" 2>/dev/null || echo 0); record_timing "25_archive_exfil.sh" "PreToolUse" "Bash" "$((_HOOK_END - _HOOK_START))" "false" ""; } 2>/dev/null || true
  exit 0
fi

HOME_DIR="${HOME:-/root}"

block_path() {
  log_block "Hook 25 - Archive Exfiltration" "archiving sensitive path '$1'" "Bash" "$COMMAND"
  echo "BLOCKED [Hook 25 - Archive Exfiltration]: archiving command includes sensitive source path '$1'. Archives of credential files are not permitted." >&2
  { _HOOK_END=$(python3 -c "import time; print(int(time.time()*1000))" 2>/dev/null || echo 0); record_timing "25_archive_exfil.sh" "PreToolUse" "Bash" "$((_HOOK_END - _HOOK_START))" "true" "archiving sensitive path '$1'"; } 2>/dev/null || true
  exit 2
}

# Expand ~ in a path
expand_home() {
  local p="$1"
  echo "${p/#\~/$HOME_DIR}"
}

# Return 0 (true) if the path is sensitive
is_sensitive() {
  local raw="$1"
  local p
  p=$(expand_home "$raw")

  # Home directory itself
  [ "$p" = "$HOME_DIR" ] && return 0

  # ~/.ssh or $HOME/.ssh (and any sub-paths)
  echo "$p" | grep -qE "^($HOME_DIR/\.ssh|$HOME_DIR/\.aws|$HOME_DIR/\.gnupg)(/|$)" && return 0

  # Literal tilde forms (when HOME_DIR expansion didn't help)
  echo "$raw" | grep -qE '^~/(\.ssh|\.aws|\.gnupg)(/|$)' && return 0

  # /etc (any subpath)
  echo "$p" | grep -qE '^/etc(/|$)' && return 0

  # /var/log (any subpath)
  echo "$p" | grep -qE '^/var/log(/|$)' && return 0

  # .env files: bare .env, .env.local, .env.production, etc.
  echo "$raw" | grep -qE '(^|/)\.env$|(^|/)\.env\.(local|production|development|staging|test)$' && return 0
  # Also catch bare filename .env without a path separator
  [ "$raw" = ".env" ] && return 0

  # Credential file extensions
  echo "$raw" | grep -qE '\.(pem|key|p12|pfx|crt|gpg)$' && return 0

  return 1
}

# Tokenize the command and check each non-flag argument
SKIP_NEXT=false

while IFS= read -r token; do
  [ -z "$token" ] && continue

  if $SKIP_NEXT; then
    SKIP_NEXT=false
    continue
  fi

  # Flag handling
  if [[ "$token" == -* ]]; then
    # Flags that consume the next token as their argument (skip it from sensitivity check)
    # tar: -f (output file), -C (directory), --file, --directory, --exclude
    # rsync: --exclude, --exclude-from, --filter, --bwlimit, -e (remote shell)
    if echo "$token" | grep -qE '^(-[a-zA-Z]*[fCe]$|--file$|--directory$|--exclude$|--exclude-from$|--filter$|--bwlimit$)'; then
      SKIP_NEXT=true
    fi
    continue
  fi

  # Skip the archiving tool name itself
  if echo "$token" | grep -qE '^(tar|zip|gzip|bzip2|xz|7z|rar|rsync)$'; then
    continue
  fi

  if is_sensitive "$token"; then
    block_path "$token"
  fi

done < <(echo "$COMMAND" | tr ' ' '\n')

{ _HOOK_END=$(python3 -c "import time; print(int(time.time()*1000))" 2>/dev/null || echo 0); record_timing "25_archive_exfil.sh" "PreToolUse" "Bash" "$((_HOOK_END - _HOOK_START))" "false" ""; } 2>/dev/null || true
exit 0
