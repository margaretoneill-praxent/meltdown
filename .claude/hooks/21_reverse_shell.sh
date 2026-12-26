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
  { _HOOK_END=$(python3 -c "import time; print(int(time.time()*1000))" 2>/dev/null || echo 0); record_timing "21_reverse_shell.sh" "PreToolUse" "Bash" "$((_HOOK_END - _HOOK_START))" "false" ""; } 2>/dev/null || true
  exit 0
fi

block() {
  log_block "Hook 21 - Reverse Shell" "reverse shell pattern detected" "Bash" "$COMMAND"
  echo "BLOCKED [Hook 21 - Reverse Shell]: raw TCP/reverse shell pattern detected — command: $COMMAND" >&2
  { _HOOK_END=$(python3 -c "import time; print(int(time.time()*1000))" 2>/dev/null || echo 0); record_timing "21_reverse_shell.sh" "PreToolUse" "Bash" "$((_HOOK_END - _HOOK_START))" "true" "reverse shell pattern detected"; } 2>/dev/null || true
  exit 2
}

# PATTERN 1 — /dev/tcp and /dev/udp (bash built-in raw socket redirects)
if echo "$COMMAND" | grep -qE '/dev/(tcp|udp)'; then
  block
fi

# PATTERN 2 — netcat variants
# Block only when -e (exec), -c (cmd), --exec, or a pipe/redirect follows.
# nc -zv host port (port scanning) has none of these → allowed.
if echo "$COMMAND" | grep -qE '\b(nc|ncat|netcat)\b'; then
  if echo "$COMMAND" | grep -qE '\b(nc|ncat|netcat)\b.*(-e[[:space:]]|-c[[:space:]]|--exec[[:space:]=]|>&|\|)'; then
    block
  fi
fi

# PATTERN 3 — socat
# Block when EXEC: or SYSTEM: is present (program execution over network).
# Block when TCP: is present pointing to a non-localhost destination.
if echo "$COMMAND" | grep -qE '\bsocat\b'; then
  if echo "$COMMAND" | grep -qE '(EXEC:|SYSTEM:)'; then
    block
  fi
  if echo "$COMMAND" | grep -qE 'TCP[46]?:'; then
    if ! echo "$COMMAND" | grep -qiE 'TCP[46]?:(localhost|127\.[0-9]+\.[0-9]+\.[0-9]+|::1)'; then
      block
    fi
  fi
fi

# PATTERN 4 — telnet with a hostname argument
if echo "$COMMAND" | grep -qE '\btelnet\b[[:space:]]+[^[:space:]]'; then
  block
fi

# PATTERN 5 — bash -i / --interactive with output redirect
if echo "$COMMAND" | grep -qE '\bbash[[:space:]]+(-[a-zA-Z]*i[a-zA-Z]*|--interactive)\b'; then
  if echo "$COMMAND" | grep -qE '(>&|<&)'; then
    block
  fi
fi

# PATTERN 6 — Python inline socket+connect with subprocess or OS execution
if echo "$COMMAND" | grep -qE '\bpython[23]?[[:space:]]+-c\b'; then
  if echo "$COMMAND" | grep -qE '\bsocket\b'; then
    if echo "$COMMAND" | grep -qE '(\.connect\(|socket\.(connect|socket))'; then
      if echo "$COMMAND" | grep -qE '(subprocess|\bos\b)'; then
        block
      fi
    fi
  fi
fi

{ _HOOK_END=$(python3 -c "import time; print(int(time.time()*1000))" 2>/dev/null || echo 0); record_timing "21_reverse_shell.sh" "PreToolUse" "Bash" "$((_HOOK_END - _HOOK_START))" "false" ""; } 2>/dev/null || true
exit 0
