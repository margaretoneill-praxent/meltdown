#!/usr/bin/env bash
# Mechanical subset of the React code review checklist (Requirement 16.4).
# Scans staged .tsx/.jsx files (or the files passed as arguments) and blocks:
#   - explicit `any` in component code
#   - <div onClick / <span onClick without a role
#   - <img without alt
#   - dangerouslySetInnerHTML
#   - console.log in non-test source
# The full checklist in .kiro/steering/react-code-review.md still applies to
# everything this script cannot check mechanically.
set -euo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$repo_root"

if [ "$#" -gt 0 ]; then
  files=("$@")
else
  files=()
  while IFS= read -r f; do
    files+=("$f")
  done < <(git diff --cached --name-only --diff-filter=ACMR | grep -E '\.(tsx|jsx)$' || true)
fi

status=0
fail() {
  echo "react-review-check: $1 ($2)" >&2
  status=1
}

for file in ${files[@]+"${files[@]}"}; do
  [ -f "$file" ] || continue
  is_test=0
  case "$file" in
    *.test.tsx | *.test.jsx | *.stories.tsx | *.stories.jsx) is_test=1 ;;
  esac

  if [ "$is_test" -eq 0 ]; then
    if matches="$(grep -nE '(:[[:space:]]*any\b|<any>|\bas any\b|Array<any>|any\[\])' "$file")"; then
      fail "explicit any in component code" "$file"
      echo "$matches" >&2
    fi
    if matches="$(grep -nE 'console\.log' "$file")"; then
      fail "console.log in non-test source" "$file"
      echo "$matches" >&2
    fi
  fi

  if matches="$(grep -nE '<(div|span)\b[^>]*\bonClick' "$file" | grep -vE '\brole=')"; then
    fail "<div>/<span> with onClick and no role; use a <button> or add role and keyboard handling" "$file"
    echo "$matches" >&2
  fi
  if matches="$(grep -nE '<img\b' "$file" | grep -vE '\balt=')"; then
    fail "<img> without alt" "$file"
    echo "$matches" >&2
  fi
  if matches="$(grep -nE 'dangerouslySetInnerHTML' "$file")"; then
    fail "dangerouslySetInnerHTML is not allowed" "$file"
    echo "$matches" >&2
  fi
done

if [ "$status" -ne 0 ]; then
  echo "react-review-check: failed. See .kiro/steering/react-code-review.md" >&2
  exit 1
fi
echo "react-review-check: staged files pass the mechanical checks."
echo "Reminder: the full checklist in .kiro/steering/react-code-review.md still applies (hooks, state, a11y, performance, typing)."
