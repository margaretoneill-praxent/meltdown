#!/usr/bin/env bash
# Praxent Guard dedup: skip if the plugin auto-registered this hook AND a
# committed copy also exists in this project (see lib/dedup_guard.sh).
source "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/lib/dedup_guard.sh" 2>/dev/null && skip_if_duplicate "${BASH_SOURCE[0]}" && exit 0
set -euo pipefail

if [ "${HOOK_EMERGENCY_BYPASS:-}" = "1" ]; then
  echo "BYPASS: $(basename "$0") skipped via HOOK_EMERGENCY_BYPASS" >&2
  exit 0
fi

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PLUGIN_ROOT="${CLAUDE_PLUGIN_ROOT:-$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)}"
ALLOWLIST="$PLUGIN_ROOT/config/approved_domains.txt"
# shellcheck disable=SC1091
source "${SCRIPT_DIR}/lib/log_block.sh" 2>/dev/null || true
source "${SCRIPT_DIR}/lib/timer.sh" 2>/dev/null || true

INPUT=$(cat)
_HOOK_START=$(python3 -c "import time; print(int(time.time()*1000))" 2>/dev/null || echo 0)
COMMAND=$(echo "$INPUT" | jq -r '.tool_input.command // empty' 2>/dev/null || true)

if [ -z "$COMMAND" ]; then
  { _HOOK_END=$(python3 -c "import time; print(int(time.time()*1000))" 2>/dev/null || echo 0); record_timing "22_git_exfiltration.sh" "PreToolUse" "Bash" "$((_HOOK_END - _HOOK_START))" "false" ""; } 2>/dev/null || true
  exit 0
fi

# Only inspect git subcommands that transfer to/from remotes
if ! echo "$COMMAND" | grep -qE '\bgit\s+(push|clone|fetch|pull|remote\s+add|ls-remote)\b'; then
  { _HOOK_END=$(python3 -c "import time; print(int(time.time()*1000))" 2>/dev/null || echo 0); record_timing "22_git_exfiltration.sh" "PreToolUse" "Bash" "$((_HOOK_END - _HOOK_START))" "false" ""; } 2>/dev/null || true
  exit 0
fi

# Extract any explicit remote URL from the command
URL=$(echo "$COMMAND" | grep -oE '(https?://|git@|ssh://|git://)[^[:space:]]+' | head -1 || true)

# No explicit URL present — named remote (e.g., git push origin main). Allow.
if [ -z "$URL" ]; then
  { _HOOK_END=$(python3 -c "import time; print(int(time.time()*1000))" 2>/dev/null || echo 0); record_timing "22_git_exfiltration.sh" "PreToolUse" "Bash" "$((_HOOK_END - _HOOK_START))" "false" ""; } 2>/dev/null || true
  exit 0
fi

# Parse domain from URL
extract_domain() {
  local url="$1"
  local domain=""
  if echo "$url" | grep -qE '^git@'; then
    # git@host:user/repo.git → host
    domain=$(echo "$url" | sed 's/^git@//' | cut -d: -f1)
  else
    # https://host/path, ssh://host/path, git://host/path → host
    domain=$(echo "$url" | sed 's|^[a-z+]*://||' | cut -d/ -f1 | cut -d: -f1 | cut -d@ -f2)
  fi
  # Strip trailing .git if it somehow ended up in the domain
  domain="${domain%.git}"
  echo "$domain"
}

DOMAIN=$(extract_domain "$URL")

if [ -z "$DOMAIN" ]; then
  { _HOOK_END=$(python3 -c "import time; print(int(time.time()*1000))" 2>/dev/null || echo 0); record_timing "22_git_exfiltration.sh" "PreToolUse" "Bash" "$((_HOOK_END - _HOOK_START))" "false" ""; } 2>/dev/null || true
  exit 0
fi

# Check if domain is approved
is_approved() {
  local domain="$1"
  # Pre-approved git hosting services
  for pre in github.com gitlab.com bitbucket.org; do
    if [ "$domain" = "$pre" ] || [[ "$domain" == *".$pre" ]]; then
      return 0
    fi
  done
  # Check approved_domains.txt (same file as Hook 16, with parent-domain matching)
  if [ -f "$ALLOWLIST" ]; then
    local part="$domain"
    while true; do
      if grep -qxF "$part" "$ALLOWLIST" 2>/dev/null; then
        return 0
      fi
      if [[ "$part" != *.* ]]; then
        break
      fi
      part="${part#*.}"
    done
  fi
  return 1
}

if is_approved "$DOMAIN"; then
  { _HOOK_END=$(python3 -c "import time; print(int(time.time()*1000))" 2>/dev/null || echo 0); record_timing "22_git_exfiltration.sh" "PreToolUse" "Bash" "$((_HOOK_END - _HOOK_START))" "false" ""; } 2>/dev/null || true
  exit 0
fi

log_block "Hook 22 - Git Exfiltration" "git remote domain '$DOMAIN' is not approved" "Bash" "$COMMAND"
echo "BLOCKED [Hook 22 - Git Exfiltration]: git remote domain '$DOMAIN' is not on the approved list. Add it to $ALLOWLIST to permit this git operation." >&2
{ _HOOK_END=$(python3 -c "import time; print(int(time.time()*1000))" 2>/dev/null || echo 0); record_timing "22_git_exfiltration.sh" "PreToolUse" "Bash" "$((_HOOK_END - _HOOK_START))" "true" "git remote domain '$DOMAIN' is not approved"; } 2>/dev/null || true
exit 2
