#!/usr/bin/env bash
# Residual token-literal scan for script sources (Requirements 3.3, 3.4).
#
# ESLint (eslint.config.mjs) fully covers CSS files and, for JS/TS/TSX, hex
# color string literals and inline-style px sizes. It does not cover the
# patterns below inside TS/TSX/JS/JSX/MJS sources (for example CSS-in-TS
# template strings), so this regex scan remains for them. CSS files are no
# longer scanned here:
#   - hex color literals (#rgb / #rrggbb / #rrggbbaa) embedded in any string
#   - rgb()/rgba() color functions
#   - padding/margin/gap/inset/offset declarations with px literals and no
#     var() reference (covers CSS-in-TS template strings)
#   - @media/@container conditions with hard-coded px widths
#
# Sanctioned homes for raw literals: tokens/winter.css and tokens/src/index.ts.
# The pre-commit gate (task 5.1) runs this alongside eslint and prettier.
set -euo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
status=0

while IFS= read -r file; do
  case "$file" in
    */node_modules/*) continue ;;
    "$repo_root/tokens/winter.css") continue ;;
    "$repo_root/tokens/src/index.ts") continue ;;
  esac
  if grep -nE '#[0-9a-fA-F]{3,4}([0-9a-fA-F]{2})?([0-9a-fA-F]{2})?[[:>:]]' "$file" 2>/dev/null; then
    echo "ERROR: hard-coded hex color literal in $file (Requirement 3.4)" >&2
    status=1
  fi
  if grep -nE '\brgba?\(' "$file" 2>/dev/null; then
    echo "ERROR: hard-coded rgb()/rgba() color in $file (Requirement 3.4)" >&2
    status=1
  fi
  if grep -nE '(padding|margin|gap|inset|offset)(-[a-z]+)?[[:space:]]*:[^;]*[0-9]px' "$file" 2>/dev/null \
     && ! grep -qE 'var\(--meltdown-' "$file"; then
    echo "ERROR: hard-coded spacing px literal in $file (Requirement 3.4)" >&2
    status=1
  fi
  if grep -nE '@(media|container)[^{]*[0-9]+px' "$file" 2>/dev/null; then
    echo "ERROR: hard-coded media/container query width in $file (Requirements 3.8, 3.9)" >&2
    status=1
  fi
done < <(find "$repo_root" \
  \( -path "$repo_root/node_modules" -o -path "$repo_root/.git" \
     -o -name dist -o -path "$repo_root/dist" -o -path "$repo_root/build" \
     -o -path "$repo_root/coverage" -o -name storybook-static \) -prune \
  -o -type f \( -name '*.ts' -o -name '*.tsx' \
     -o -name '*.js' -o -name '*.jsx' -o -name '*.mjs' \) -print)

if [ "$status" -ne 0 ]; then
  echo "lint-token-literals: failed; replace raw literals with --meltdown-* tokens" >&2
  exit 1
fi
echo "lint-token-literals: clean"
