#!/usr/bin/env bash
# ThunderScout: ask for /thunderscout-qa before UI/API code is committed or a PR is opened.
# Runs as a Claude Code PreToolUse hook on Bash (JSON on stdin). Lets the command through when:
#   - it is not `git commit` / `gh pr create`,
#   - no UI/API file is in it (tests, docs, config-only commits pass),
#   - every UI/API file in it is exactly the version /thunderscout-qa reviewed (mark-qa-done.sh),
#   - the command contains "[skip qa]" or SKIP_QA_GATE=1 is set.
# Otherwise it denies the command with a short reason; the agent runs /thunderscout-qa and retries.
set -u
[ "${SKIP_QA_GATE:-0}" = "1" ] && exit 0
INPUT=$(cat 2>/dev/null || true)
CMD=$(printf '%s' "$INPUT" | python3 -c 'import json,sys
try: print(json.load(sys.stdin).get("tool_input",{}).get("command",""))
except Exception: pass' 2>/dev/null)
printf '%s' "$CMD" | grep -qE '(^|[;&|[:space:]])(git[[:space:]]+commit|gh[[:space:]]+pr[[:space:]]+create)([[:space:]]|$)' || exit 0
printf '%s' "$CMD" | grep -q '\[skip qa\]' && exit 0

ROOT=$(git -C "${CLAUDE_PROJECT_DIR:-.}" rev-parse --show-toplevel 2>/dev/null) || exit 0
cd "$ROOT" || exit 0
UIAPI_RE='^(src/app/ui/|src/app/\(app\)/|src/app/\(auth\)/|src/app/api/|src/middleware\.ts$|src/game/)'
MARK="$(git rev-parse --git-dir)/qa-gate/reviewed"

if printf '%s' "$CMD" | grep -qE 'gh[[:space:]]+pr[[:space:]]+create'; then
  # PR: every UI/API file that differs from main, as committed on this branch.
  BASE=$(git merge-base HEAD main 2>/dev/null || git merge-base HEAD origin/main 2>/dev/null) || exit 0
  FILES=$(git diff --name-only "$BASE" HEAD | grep -E "$UIAPI_RE" || true)
  blob() { git rev-parse "HEAD:$1" 2>/dev/null; }
else
  # Commit: what is staged, plus tracked changes when the command uses -a/--all.
  FILES=$(git diff --cached --name-only | grep -E "$UIAPI_RE" || true)
  if printf '%s' "$CMD" | grep -qE 'git[[:space:]]+commit[^;&|]*[[:space:]](-[a-zA-Z]*a[a-zA-Z]*|--all)([[:space:]]|$)'; then
    FILES=$( { printf '%s\n' "$FILES"; git diff --name-only | grep -E "$UIAPI_RE"; } | sed '/^$/d' | sort -u)
    blob() { git hash-object "$1" 2>/dev/null; }
  else
    blob() { git ls-files -s -- "$1" | awk '{print $2}'; }
  fi
fi
[ -z "$FILES" ] && exit 0

MISSING=()
while IFS= read -r f; do
  [ -z "$f" ] && continue
  [ -e "$f" ] || [ -n "$(git ls-files -s -- "$f")" ] || continue   # deleted file: nothing to review
  b=$(blob "$f")
  grep -qxF "$f $b" "$MARK" 2>/dev/null || MISSING+=("$f")
done <<< "$FILES"
[ ${#MISSING[@]} -eq 0 ] && exit 0

LIST=$(printf '%s\n' "${MISSING[@]}" | head -5 | tr '\n' ' ' | sed 's/ $//; s/"/\\"/g')
[ ${#MISSING[@]} -gt 5 ] && LIST="$LIST (+$(( ${#MISSING[@]} - 5 )) more)"
printf '{"hookSpecificOutput":{"hookEventName":"PreToolUse","permissionDecision":"deny","permissionDecisionReason":"UI/API code not reviewed by /thunderscout-qa yet: %s. Run /thunderscout-qa (it records what it reviewed), then commit again. Add [skip qa] to the command to commit anyway."}}\n' "$LIST"
exit 0
