#!/usr/bin/env bash
# Praxent Guard dedup: skip if the plugin auto-registered this hook AND a
# committed copy also exists in this project (see lib/dedup_guard.sh).
source "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/lib/dedup_guard.sh" 2>/dev/null && skip_if_duplicate "${BASH_SOURCE[0]}" && exit 0
# Hook 16 - Network Allowlist
# Blocks curl/wget/WebFetch calls to domains not in the approved list.
# Events: PreToolUse[Bash], PreToolUse[WebFetch]

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PLUGIN_ROOT="${CLAUDE_PLUGIN_ROOT:-$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)}"
ALLOWLIST="$PLUGIN_ROOT/config/approved_domains.txt"
# shellcheck disable=SC1091
source "${SCRIPT_DIR}/lib/log_block.sh" 2>/dev/null || true
source "${SCRIPT_DIR}/lib/timer.sh" 2>/dev/null || true

# Emergency bypass
if [ "${HOOK_EMERGENCY_BYPASS:-}" = "1" ]; then
  exit 0
fi

# Read ALL stdin once and store — stdin can only be consumed once.
INPUT=$(cat)
_HOOK_START=$(python3 -c "import time; print(int(time.time()*1000))" 2>/dev/null || echo 0)

# ---------------------------------------------------------------------------
# Helper: extract domain from URL
# ---------------------------------------------------------------------------
extract_domain() {
  local url="$1"
  # Strip scheme
  local domain="${url#*://}"
  # Strip path and query
  domain="${domain%%/*}"
  domain="${domain%%\?*}"
  # Strip port
  domain="${domain%%:*}"
  # Strip trailing dot
  domain="${domain%.}"
  echo "$domain"
}

# ---------------------------------------------------------------------------
# Helper: check if domain is approved
# ---------------------------------------------------------------------------
is_approved() {
  local domain="$1"
  # Pre-approved internal domains
  for pre in api.anthropic.com registry.npmjs.org pypi.org crates.io api.osv.dev; do
    if [ "$domain" = "$pre" ] || [[ "$domain" == *".$pre" ]]; then
      return 0
    fi
  done
  # Check allowlist file
  if [ ! -f "$ALLOWLIST" ]; then
    return 1
  fi
  local part="$domain"
  while true; do
    # Check exact match in file (ignore comments)
    if grep -qxF "$part" "$ALLOWLIST" 2>/dev/null; then
      return 0
    fi
    # Strip leftmost label
    if [[ "$part" != *.* ]]; then
      break
    fi
    part="${part#*.}"
  done
  return 1
}

# ---------------------------------------------------------------------------
# Parse event
# ---------------------------------------------------------------------------
HOOK_EVENT=$(echo "$INPUT" | jq -r '.hook_event_name // empty')
TOOL_NAME=$(echo "$INPUT"  | jq -r '.tool_name // empty')
COMMAND=$(echo "$INPUT"    | jq -r '.tool_input.command // empty')

URL=""

if [ "$TOOL_NAME" = "WebFetch" ]; then
  URL=$(echo "$INPUT" | jq -r '.tool_input.url // empty')
elif [ "$TOOL_NAME" = "Bash" ]; then
  # Only process if the command contains curl or wget
  if echo "$COMMAND" | grep -qE '\b(curl|wget)\b'; then
    URL=$(echo "$COMMAND" | grep -oE 'https?://[^[:space:]"'"'"']+' 2>/dev/null | head -1 || true)
  fi
fi

# If no URL extracted, this is not a network command — allow
if [ -z "$URL" ]; then
  { _HOOK_END=$(python3 -c "import time; print(int(time.time()*1000))" 2>/dev/null || echo 0); record_timing "16_network_allowlist.sh" "PreToolUse" "$TOOL_NAME" "$((_HOOK_END - _HOOK_START))" "false" ""; } 2>/dev/null || true
  exit 0
fi

DOMAIN=$(extract_domain "$URL")

if [ -z "$DOMAIN" ]; then
  { _HOOK_END=$(python3 -c "import time; print(int(time.time()*1000))" 2>/dev/null || echo 0); record_timing "16_network_allowlist.sh" "PreToolUse" "$TOOL_NAME" "$((_HOOK_END - _HOOK_START))" "false" ""; } 2>/dev/null || true
  exit 0
fi

if is_approved "$DOMAIN"; then
  { _HOOK_END=$(python3 -c "import time; print(int(time.time()*1000))" 2>/dev/null || echo 0); record_timing "16_network_allowlist.sh" "PreToolUse" "$TOOL_NAME" "$((_HOOK_END - _HOOK_START))" "false" ""; } 2>/dev/null || true
  exit 0
fi

log_block "Hook 16 - Network Allowlist" "domain '$DOMAIN' is not approved" "$TOOL_NAME" "$URL"
echo "BLOCKED [Hook 16 - Network Allowlist]: Domain '$DOMAIN' is not approved. Add it to $ALLOWLIST to permit this request." >&2
{ _HOOK_END=$(python3 -c "import time; print(int(time.time()*1000))" 2>/dev/null || echo 0); record_timing "16_network_allowlist.sh" "PreToolUse" "$TOOL_NAME" "$((_HOOK_END - _HOOK_START))" "true" "domain '$DOMAIN' is not approved"; } 2>/dev/null || true
exit 2
