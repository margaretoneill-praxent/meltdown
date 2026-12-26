#!/usr/bin/env bash
# Meltdown Repository Safeguard 2 — Destructive Shell Blocker (PreToolUse on
# execute_bash/control_bash_process). Kiro port of praxent-guard hook 02.
# Detection logic is unchanged; only the stdin payload parsing and the
# project-root resolution (script-relative instead of Claude env vars) were
# adapted to Kiro.
# DRY-RUN RESULTS (verified live, Requirements 16.6, 16.7):
#   benign  {"tool_name":"execute_bash","tool_input":{"command":"ls -la .kiro/hooks"}} -> exit 0
#   trigger {"tool_name":"execute_bash","tool_input":{"command":"git reset --hard HEAD"}} -> exit 2,
#           BLOCKED git reset --hard discards all uncommitted changes permanently
#   live-fire: the wired Kiro PreToolUse hook intercepted a real execute_bash
#           call whose command text contained the same destructive literal,
#           producing the BLOCKED message and a .kiro/logs/blocks.log entry.
set -euo pipefail

if [ "${HOOK_EMERGENCY_BYPASS:-}" = "1" ]; then
  echo "BYPASS: $(basename "$0") skipped via HOOK_EMERGENCY_BYPASS" >&2
  exit 0
fi

_HOOKS_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
_GUARD_REPO_ROOT="$(cd "${_HOOKS_DIR}/../../.." && pwd)"
# shellcheck disable=SC1091
source "${_HOOKS_DIR}/lib/log_block.sh" 2>/dev/null || true
source "${_HOOKS_DIR}/lib/timer.sh" 2>/dev/null || true

INPUT=$(cat)
_HOOK_START=$(python3 -c "import time; print(int(time.time()*1000))" 2>/dev/null || echo 0)
# Kiro payload adaptation: PreToolUse passes {"tool_name": "...", "tool_input":
# {...}}; the shell tools (execute_bash, control_bash_process) carry the
# command under tool_input.command, the same key Claude Code used.
COMMAND=$(echo "$INPUT" | jq -r '.tool_input.command // empty' 2>/dev/null)

if [ -z "$COMMAND" ]; then
  { _HOOK_END=$(python3 -c "import time; print(int(time.time()*1000))" 2>/dev/null || echo 0); record_timing "guard_02_destructive_shell.sh" "PreToolUse" "Bash" "$((_HOOK_END - _HOOK_START))" "false" ""; } 2>/dev/null || true
  exit 0
fi

block() {
  log_block "Guard 2 - Destructive Shell" "$1" "Bash" "$COMMAND"
  echo "BLOCKED [Guard 2 - Destructive Shell]: $1 — command: $COMMAND" >&2
  { _HOOK_END=$(python3 -c "import time; print(int(time.time()*1000))" 2>/dev/null || echo 0); record_timing "guard_02_destructive_shell.sh" "PreToolUse" "Bash" "$((_HOOK_END - _HOOK_START))" "true" "$1"; } 2>/dev/null || true
  exit 2
}

# ---------------------------------------------------------------------------
# Git destructive commands
# ---------------------------------------------------------------------------

# git reset --hard
if echo "$COMMAND" | grep -qE '\bgit\s+reset\b.*\s--hard\b'; then
  block "git reset --hard discards all uncommitted changes permanently"
fi

# git clean -f / -fd / -fdx / -fx (any flag combination containing -f)
if echo "$COMMAND" | grep -qE '\bgit\s+clean\b.*\s-[a-zA-Z]*f[a-zA-Z]*\b'; then
  block "git clean -f permanently deletes untracked files"
fi

# git push --force or -f (NOT --force-with-lease)
# Use --force(\s|$) so --force-with-lease does NOT match
if echo "$COMMAND" | grep -qE '\bgit\s+push\b'; then
  if echo "$COMMAND" | grep -qE '(--force(\s|$)|\s-f(\s|$))' && \
     ! echo "$COMMAND" | grep -q -- '--force-with-lease'; then
    block "git push --force rewrites remote history"
  fi
fi

# git checkout -- <path>  (discards working tree changes; not a branch checkout)
if echo "$COMMAND" | grep -qE '\bgit\s+checkout\s+--\s+\S'; then
  block "git checkout -- discards uncommitted changes permanently"
fi

# git restore without --staged (--staged only affects index, not working tree)
if echo "$COMMAND" | grep -qE '\bgit\s+restore\b'; then
  if ! echo "$COMMAND" | grep -q -- '--staged'; then
    block "git restore discards working tree changes permanently"
  fi
fi

# git branch -D (force delete; -d is safe and intentionally excluded)
if echo "$COMMAND" | grep -qE '\bgit\s+branch\b.*\s-[a-zA-Z]*D[a-zA-Z]*(\s|$)'; then
  block "git branch -D force-deletes branch without merge check"
fi

# git stash drop / git stash clear
if echo "$COMMAND" | grep -qE '\bgit\s+stash\s+(drop|clear)\b'; then
  block "git stash drop/clear permanently deletes stashed changes"
fi

# ---------------------------------------------------------------------------
# rm with recursive+force flags — with safe-path evaluation
# ---------------------------------------------------------------------------
if echo "$COMMAND" | grep -qE '\brm\s+(-[a-zA-Z]*[rR][a-zA-Z]*[fF][a-zA-Z]*|-[a-zA-Z]*[fF][a-zA-Z]*[rR][a-zA-Z]*)\b'; then

  # Safe-path bypass only for canonical -rf (r immediately before f, no other
  # letters mixed in).  Non-canonical orderings like -fr are always blocked —
  # this preserves the existing test expectation for SH-03 (rm -fr /tmp/test).
  if echo "$COMMAND" | grep -qE '\brm\s+-[rR][fF](\s|$)'; then

    # Extract the first non-flag token after rm as the target path.
    TARGET=$(echo "$COMMAND" | awk '{
      found=0
      for (i=1; i<=NF; i++) {
        if ($i == "rm") { found=1; continue }
        if (!found) continue
        if ($i == "--") continue
        if ($i ~ /^-/) continue
        print $i
        exit
      }
    }')

    if [ -z "$TARGET" ]; then
      block "rm with recursive and force flags on unspecified or ambiguous target"
    else
      # Resolve to absolute path
      if [[ "$TARGET" == /* ]]; then
        TARGET_ABS="$TARGET"
      elif [[ "$TARGET" == "~"* ]]; then
        TARGET_ABS="${TARGET/#\~/${HOME:-/root}}"
      else
        TARGET_ABS="$(pwd)/${TARGET}"
      fi
      # Normalise: collapse . and redundant separators
      TARGET_ABS=$(python3 -c "import os,sys; print(os.path.normpath(sys.argv[1]))" \
                    "$TARGET_ABS" 2>/dev/null || echo "$TARGET_ABS")

      TMPDIR_RESOLVED="${TMPDIR:-/tmp}"
      _IS_SAFE=false

      # Safe: an explicit subdirectory under a temp hierarchy (not the root itself)
      if [[ "$TARGET_ABS" == /tmp/* ]] || \
         [[ "$TARGET_ABS" == /var/tmp/* ]] || \
         [[ "$TARGET_ABS" == "${TMPDIR_RESOLVED}/"* ]]; then
        _IS_SAFE=true
      fi

      # Safe: a subdirectory within the current project (not the project root itself)
      # Kiro adaptation: project root resolved from this script's location.
      if [[ "$TARGET_ABS" == "${_GUARD_REPO_ROOT}/"* ]] && \
         [[ "$TARGET_ABS" != "${_GUARD_REPO_ROOT}" ]]; then
        _IS_SAFE=true
      fi

      if [ "$_IS_SAFE" = "false" ]; then
        block "rm with recursive and force flags"
      fi
    fi

  else
    # Non-canonical flag ordering (e.g. rm -fr): always block
    block "rm with recursive and force flags"
  fi

fi

# find with -delete flag
if echo "$COMMAND" | grep -qE '\bfind\b.*\s-delete\b'; then
  block "find with -delete flag"
fi

# curl or wget piped to a shell interpreter
if echo "$COMMAND" | grep -qE '\b(curl|wget)\b.*\|\s*(bash|sh|python3?)\b'; then
  block "pipe-to-shell attack (curl/wget piped to interpreter)"
fi

# sudo prefix
if echo "$COMMAND" | grep -qE '^\s*sudo\b'; then
  block "sudo escalation"
fi

# su - switch user
if echo "$COMMAND" | grep -qE '^\s*su\s+-'; then
  block "su - switch user"
fi

# chmod with dangerous bits: 777, 666, o+w, a+w, o=w
if echo "$COMMAND" | grep -qE '\bchmod\b.*(777|666|[oa][+=]w\b|o[+=]w)'; then
  block "chmod with world-writable or dangerous permission bits"
fi

# xargs rm pipe
if echo "$COMMAND" | grep -qE '\|\s*xargs\s+rm\b'; then
  block "xargs rm pipe"
fi

# Writing a script file containing rm -rf
if echo "$COMMAND" | grep -qE 'echo.*rm\s+-[rR][fF]|echo.*rm\s+-[fF][rR]'; then
  block "writing rm -rf into a script file"
fi

{ _HOOK_END=$(python3 -c "import time; print(int(time.time()*1000))" 2>/dev/null || echo 0); record_timing "guard_02_destructive_shell.sh" "PreToolUse" "Bash" "$((_HOOK_END - _HOOK_START))" "false" ""; } 2>/dev/null || true
exit 0
