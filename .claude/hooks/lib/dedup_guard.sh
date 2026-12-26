#!/usr/bin/env bash
# Praxent Guard - plugin/committed dedup guard (bash).
# Source this file, then call `skip_if_duplicate "$0"`. Returns 0 (true)
# only if this hook is running from the plugin's own hooks/ directory, a
# same-named committed copy also exists at
# $CLAUDE_PROJECT_DIR/.claude/hooks/, AND that committed copy's content is
# byte-identical to this file - in that case the committed copy is
# genuinely the same enforcement logic, and the caller can skip without
# weakening protection.
#
# Skipping is gated on content matching, not just the name existing at the
# expected path. A name-only check would mean anyone who can write into
# $CLAUDE_PROJECT_DIR/.claude/hooks/ could silently disable this hook
# everywhere: drop a neutered stub with the right filename, and the
# plugin's own real copy would defer to it and skip itself too, leaving
# nothing actually enforcing. Requiring the content to match means a
# tampered or stale committed copy is simply not treated as a duplicate -
# the plugin's real copy keeps running normally. See
# tests/suites/test_00c_dedup_guard.sh for the case this closes.
#
# Same rationale as lib/dedup_guard.py - read that file for the full
# explanation. Any uncertainty resolves to "run normally" (return 1),
# never to a silent skip of a security check.

_pg_sha256() {
  # Portable across macOS (shasum) and Linux (sha256sum); empty output on
  # any failure, which _files_match_ below correctly treats as "no match".
  if command -v sha256sum >/dev/null 2>&1; then
    sha256sum "$1" 2>/dev/null | awk '{print $1}'
  elif command -v shasum >/dev/null 2>&1; then
    shasum -a 256 "$1" 2>/dev/null | awk '{print $1}'
  fi
}

_pg_files_match() {
  local a b
  a="$(_pg_sha256 "$1")"
  b="$(_pg_sha256 "$2")"
  [ -n "$a" ] && [ "$a" = "$b" ]
}

skip_if_duplicate() {
  local hook_path="$1"
  local plugin_root="${CLAUDE_PLUGIN_ROOT:-}"
  local project_dir="${CLAUDE_PROJECT_DIR:-}"

  [ -z "$plugin_root" ] && return 1
  [ -z "$project_dir" ] && return 1

  local hook_name
  hook_name="$(basename "$hook_path")"

  local plugin_hooks_dir
  plugin_hooks_dir="$(cd "$plugin_root/hooks" 2>/dev/null && pwd)" || return 1
  local hook_dir
  hook_dir="$(cd "$(dirname "$hook_path")" 2>/dev/null && pwd)" || return 1

  [ "$hook_dir" != "$plugin_hooks_dir" ] && return 1  # not the plugin's own copy

  local committed_copy="$project_dir/.claude/hooks/$hook_name"
  [ -f "$committed_copy" ] || return 1

  # Content must match exactly - a tampered, stale, or otherwise divergent
  # committed copy is not a "duplicate" of this file for dedup purposes,
  # and this (trusted, plugin-shipped) copy must keep enforcing.
  _pg_files_match "$plugin_hooks_dir/$hook_name" "$committed_copy" && return 0
  return 1
}
