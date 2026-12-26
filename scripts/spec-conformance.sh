#!/usr/bin/env bash
# Spec Conformance Check (pre-merge gate, Requirement 16.5).
#
# Thin wrapper around scripts/spec-conformance.mjs; see that file's header for
# what is checked, the options (--root <dir>, --run-tests) and exit codes.
# Run by .husky/pre-merge-commit and by .husky/pre-push for pushes to main.
set -euo pipefail

exec node "$(dirname "$0")/spec-conformance.mjs" "$@"
