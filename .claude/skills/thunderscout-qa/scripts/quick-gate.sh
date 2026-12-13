#!/usr/bin/env bash
# ThunderScout quick gate: lint + typecheck + unit tests after a Claude turn that edited source.
# Runs as a Claude Code Stop hook (JSON on stdin) or by hand / from the skill with --force.
# Never runs e2e, never reads .env files. Disable with SKIP_QA_GATE=1.
set -u
MAX_BLOCKS=2
FORCE=0; VERBOSE=0
for a in "$@"; do case "$a" in --force) FORCE=1;; --verbose) VERBOSE=1;; esac; done
# SKIP_QA_GATE only silences the hook; an explicit --force (the skill) always runs.
[ "${SKIP_QA_GATE:-0}" = "1" ] && [ $FORCE = 0 ] && { echo "quick-gate: skipped (SKIP_QA_GATE=1)"; exit 0; }

# --- hook input ------------------------------------------------------------------------------
INPUT=""; [ $FORCE = 0 ] && [ ! -t 0 ] && INPUT=$(cat 2>/dev/null || true)
jfield() { printf '%s' "$INPUT" | sed -n "s/.*\"$1\"[[:space:]]*:[[:space:]]*\"\([^\"]*\)\".*/\1/p" | head -1; }
STOP_ACTIVE=0; printf '%s' "$INPUT" | grep -q '"stop_hook_active"[[:space:]]*:[[:space:]]*true' && STOP_ACTIVE=1
SESSION=$(jfield session_id); SESSION=${SESSION:-manual}
HOOK_CWD=$(jfield cwd)

# --- repo root regardless of cwd -------------------------------------------------------------
ROOT=""
for c in "${HOOK_CWD:-}" "${CLAUDE_PROJECT_DIR:-}" "$(cd "$(dirname "${BASH_SOURCE[0]}")/../../../.." 2>/dev/null && pwd)" "$PWD"; do
  [ -n "$c" ] && [ -d "$c" ] || continue
  ROOT=$(git -C "$c" rev-parse --show-toplevel 2>/dev/null) && [ -f "$ROOT/package.json" ] && grep -q '"name": "thunderscout"' "$ROOT/package.json" && break
  ROOT=""
done
[ -z "$ROOT" ] && { echo "quick-gate: not inside the ThunderScout repo; skipped"; exit 0; }
cd "$ROOT" || exit 0

GATE="$(git rev-parse --git-dir)/qa-gate"; mkdir -p "$GATE/last"
exec 9>"$GATE/lock"; flock -n 9 || { echo "quick-gate: another gate is running; skipped"; exit 0; }

# --- what changed: tracked + untracked, source files only --------------------------------------
SRC_RE='^(src/|e2e/|supabase/migrations/|package\.json$|pnpm-lock\.yaml$|tsconfig\.json$|next\.config\.mjs$|tailwind\.config\.ts$|postcss\.config\.mjs$|vitest\.config\.ts$|playwright\.config\.ts$|\.eslintrc\.json$)'
SRC_PATHS=(src e2e supabase/migrations package.json pnpm-lock.yaml tsconfig.json next.config.mjs tailwind.config.ts postcss.config.mjs vitest.config.ts playwright.config.ts .eslintrc.json)
CHANGED=$(git status --porcelain=v1 -uall --no-renames | cut -c4- | grep -E "$SRC_RE" || true)
if [ -z "$CHANGED" ] && [ $FORCE = 0 ]; then echo "quick-gate: no source changes; skipped"; exit 0; fi
N=$(printf '%s\n' "$CHANGED" | sed '/^$/d' | wc -l)

UNTRACKED=$(git ls-files --others --exclude-standard | grep -E "$SRC_RE" || true)
HASH=$( { git diff HEAD --no-color --no-ext-diff -- "${SRC_PATHS[@]}" 2>/dev/null
          [ -n "$UNTRACKED" ] && printf '%s\n' "$UNTRACKED" | xargs -d '\n' sha1sum 2>/dev/null; } | sha1sum | cut -c1-40 )
LAST_HASH=$(cat "$GATE/hash" 2>/dev/null || true); LAST_RESULT=$(cat "$GATE/result" 2>/dev/null || echo "?")
if [ $FORCE = 0 ] && [ "$HASH" = "$LAST_HASH" ]; then echo "quick-gate: no new source edits since last gate ($LAST_RESULT); skipped"; exit 0; fi

UIAPI=$(printf '%s\n' "$CHANGED" | grep -E '^(src/app/ui/|src/app/\(app\)/|src/app/api/|src/middleware\.ts$|src/game/)' || true)

# --- run lint, typecheck, unit in parallel ------------------------------------------------------
export CI=1 NO_COLOR=1 FORCE_COLOR=0 NEXT_TELEMETRY_DISABLED=1
if command -v pnpm >/dev/null 2>&1; then PNPM=(pnpm); else PNPM=(corepack pnpm); fi
run() { local name=$1; shift; local t0=$SECONDS; timeout -k 5 100 "$@" >"$GATE/last/$name.log" 2>&1; echo "$? $((SECONDS - t0))" >"$GATE/last/$name.rc"; }
run lint      "${PNPM[@]}" lint      & P1=$!
run typecheck "${PNPM[@]}" typecheck & P2=$!
run unit      "${PNPM[@]}" test      & P3=$!
wait $P1 $P2 $P3

rc() { cut -d' ' -f1 "$GATE/last/$1.rc"; }; secs() { cut -d' ' -f2 "$GATE/last/$1.rc"; }
label() { if [ "$(rc "$1")" = 0 ]; then echo "$1 ok $(secs "$1")s"; elif [ "$(rc "$1")" = 124 ]; then echo "$1 TIMEOUT"; else echo "$1 FAIL $(secs "$1")s"; fi; }
UNITS=$(grep -oE 'Tests +[0-9]+ passed' "$GATE/last/unit.log" | head -1 | grep -oE '[0-9]+' || echo "?")
LINE="lint: $(label lint) · typecheck: $(label typecheck) · unit: $(label unit) ($UNITS tests)"
FAILED=0; for c in lint typecheck unit; do [ "$(rc $c)" = 0 ] || FAILED=1; done

BLOCKS_FILE="$GATE/blocks.$SESSION"; BLOCKS=$(cat "$BLOCKS_FILE" 2>/dev/null || echo 0)
echo "$HASH" >"$GATE/hash"

# --- failure: <=15 lines on stderr, exit 2 -----------------------------------------------------
if [ $FAILED = 1 ]; then
  echo FAIL >"$GATE/result"
  {
    echo "quick-gate FAILED — $N source file(s) changed — $LINE"
    for c in lint typecheck unit; do
      [ "$(rc $c)" = 0 ] && continue
      echo "  $c:"
      case $c in
        lint)      grep -E '^\./|Error:' "$GATE/last/lint.log" ;;
        typecheck) grep -E 'error TS[0-9]+' "$GATE/last/typecheck.log" ;;
        unit)      grep -E '(FAIL|×|✗|AssertionError|Error:)' "$GATE/last/unit.log" ;;
      esac | head -3 | cut -c1-150 | sed 's/^/    /'
    done
    echo "  full logs: $GATE/last/{lint,typecheck,unit}.log"
    echo "Run /thunderscout-qa to review this change."
  } >&2
  [ $FORCE = 1 ] && exit 1
  if [ $STOP_ACTIVE = 1 ] && [ "$BLOCKS" -ge $MAX_BLOCKS ]; then
    echo "quick-gate: still failing after $BLOCKS blocks; not blocking again this session (loop guard)" >&2; exit 0
  fi
  echo $((BLOCKS + 1)) >"$BLOCKS_FILE"; exit 2
fi

# --- success -------------------------------------------------------------------------------------
echo ok >"$GATE/result"; echo 0 >"$BLOCKS_FILE"
if [ -n "$UIAPI" ] && [ $STOP_ACTIVE = 0 ] && [ $FORCE = 0 ]; then
  LIST=$(printf '%s\n' "$UIAPI" | head -5 | tr '\n' ' ' | sed 's/ $//; s/"/\\"/g')
  MORE=$(( $(printf '%s\n' "$UIAPI" | wc -l) - 5 )); [ $MORE -gt 0 ] && LIST="$LIST (+$MORE more)"
  printf '{"decision":"block","reason":"quick gate passed (%s). UI/API code changed: %s. Run /thunderscout-qa to review this change (it scopes e2e, review and screenshots to what changed)."}\n' "$LINE" "$LIST"
  exit 0
fi
echo "quick-gate ok — $N source file(s) changed — $LINE"
[ $VERBOSE = 1 ] && echo "logs: $GATE/last/"
exit 0
