#!/usr/bin/env bash
# Records the exact version of every changed UI/API file as reviewed by /thunderscout-qa, so
# pre-commit-qa.sh lets a commit of those versions through. Run at the end of a QA run whose verdict
# is "ready" (or after the user accepted the findings). Changing a file afterwards needs a new review.
set -u
ROOT=$(git rev-parse --show-toplevel) && cd "$ROOT" || exit 1
UIAPI_RE='^(src/app/ui/|src/app/\(app\)/|src/app/\(auth\)/|src/app/api/|src/middleware\.ts$|src/game/)'
GATE="$(git rev-parse --git-dir)/qa-gate"; mkdir -p "$GATE"; MARK="$GATE/reviewed"
# Usage: mark-qa-done.sh [file ...]. With files, only those are recorded (use this when other people's
# uncommitted work is in the tree). Without files, every changed UI/API file is recorded.
if [ $# -gt 0 ]; then
  FILES=$(printf '%s\n' "$@" | grep -E "$UIAPI_RE" | sort -u)
else
  FILES=$( { git diff --name-only HEAD; git diff --cached --name-only; git ls-files --others --exclude-standard; } | grep -E "$UIAPI_RE" | sort -u)
fi
n=0
while IFS= read -r f; do
  [ -f "$f" ] || continue
  echo "$f $(git hash-object "$f")" >> "$MARK"; n=$((n + 1))
done <<< "$FILES"
# keep the file small: last 2000 entries
tail -n 2000 "$MARK" > "$MARK.tmp" 2>/dev/null && mv "$MARK.tmp" "$MARK"
echo "mark-qa-done: $n UI/API file version(s) recorded as reviewed"
