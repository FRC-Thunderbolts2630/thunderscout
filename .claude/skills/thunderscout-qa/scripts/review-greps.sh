#!/usr/bin/env bash
# Runs the grep-able rule checks from references/review-rules.md and design-rules.md.
# usage: review-greps.sh [--changed-only] [--base <ref>]
#   --changed-only: keep only hits in files changed vs <ref> (default HEAD) + untracked files
# Prints "RULE file:line: text" lines; exit 1 when any hit remains, 0 otherwise. Never fails the build by itself:
# the reviewer decides what is pre-existing.
set -u
exec </dev/null
ROOT=$(git rev-parse --show-toplevel); cd "$ROOT"
BASE=HEAD; ONLY=0
while [ $# -gt 0 ]; do case "$1" in --changed-only) ONLY=1; shift;; --base) BASE=$2; shift 2;; *) shift;; esac; done
CHANGED=$( { git diff --name-only "$BASE" -- ; git ls-files --others --exclude-standard; } | sort -u )
emit() { # rule, lines
  local rule=$1; shift
  while IFS= read -r line; do
    [ -z "$line" ] && continue
    local file=${line%%:*}
    if [ $ONLY = 1 ] && ! printf '%s\n' "$CHANGED" | grep -qxF "$file"; then continue; fi
    echo "$rule $line"; HITS=$((HITS + 1))
  done <<< "$1"
}
HITS=0
emit A1 "$(grep -rn '@/game/2026' src --include=*.ts --include=*.tsx | grep -v '^src/game' | grep -v '\.test\.ts:')"
emit A2 "$(grep -rl "'use client'" src | xargs -r grep -nE 'supabase-server|@/app/lib/db/|@/app/lib/auth/session[^-a-z]|/analytics/event-analytics' 2>/dev/null | grep -v 'import type' | sed 's/$/ server-only module imported from a client file/')"
emit A2 "$(grep -rn 'process.env.SUPABASE_SERVICE_ROLE_KEY\|NEXT_PUBLIC_SUPABASE' src | grep -v 'supabase-server.ts')"
emit A3 "$(for f in $(find src/app/api -name route.ts); do grep -qE 'requireSession|requireCap|getSession' "$f" || case "$f" in *api/health/*|*api/cron/*|*api/auth/login/*|*api/auth/bootstrap/*|*api/auth/logout/*|*api/qa/event/*) ;; *) echo "$f:1: no requireSession/requireCap";; esac; done)"
emit A4 "$(find src/app/api/admin src/app/api/picklists -name route.ts | xargs -r grep -L 'requireCap(' | sed 's/$/:1: role-gated route without requireCap/')"
emit A4 "$(grep -rnE "role (===|!==) '|requireAdmin" src/app --include=*.ts --include=*.tsx | grep -v 'lib/auth/permissions.ts\|lib/db/scouters.ts\|\.test\.ts:' | sed 's/$/ role compared by name (use can(role, cap) from lib\/auth\/permissions)/')"
emit A5 "$(find src/app/api -name route.ts | xargs -r grep -L 'force-dynamic' | sed 's/$/:1: missing export const dynamic = force-dynamic/')"
emit A6 "$(find src/app/api -name route.ts | xargs -r grep -ln 'request\.json()' | sed 's/$/:1: bare request.json() (use parseBody + schema.ts)/')"
emit A7 "$(grep -rn 'NextResponse.json({ *error' src/app/api)"
emit A9 "$(grep -n 'api(\|fetch(' src/app/ui/scout/match-form.tsx src/app/ui/form/*.tsx "src/app/(app)/scout/slot/page.tsx" 2>/dev/null)"
emit A10 "$(grep -nE "scouterName: '|data: \{[^}]*\bname: '" e2e/*.spec.ts | grep -v "qaName\|__qa__")"
emit A12 "$(git diff --name-only "$BASE" | grep -E '^\.env' | sed 's/$/:1: env file in the diff/')"
emit A15 "$(grep -rn 'setActive: true\|active_event_id' e2e/ 2>/dev/null | grep -v '^e2e/helpers.ts' | sed 's/$/ test switches the team-wide active event (use seedEvent: per-test ts_qa_event cookie)/')"
# A16: scouting pages must be static shells the service worker can serve offline (old dynamic routes are redirects only)
emit A16 "$(find "src/app/(app)/scout" "src/app/(app)/pit" -path '*\[*' -name page.tsx 2>/dev/null | xargs -r grep -L 'redirect(' | sed 's/$/:1: dynamic scouting route that is not a redirect (offline.html with no signal; use slotHref\/pitHref)/')"
emit A16 "$(grep -rnE '`/(scout|pit)/\$\{' src --include=*.tsx --include=*.ts | sed 's/$/ link to a dynamic scouting URL (use slotHref\/pitHref from lib\/routes)/')"
# A17: network calls on the scouting path need a timeout
emit A17 "$(grep -nE '\b(api|fetch)\(' src/app/ui/pit/pit-form.tsx src/app/lib/offline/*.ts src/app/lib/auth/use-session.tsx 2>/dev/null | grep -v 'timeoutMs\|signal\|AbortSignal\|\.test\.ts' | grep -v '^[^:]*:[0-9]*: *//' | grep -v 'export async function\|import ' | sed 's/$/ network call without a timeout on the scouting path/')"
# A18: outbox rows carry their author
emit A18 "$(grep -rn 'enqueue(' src --include=*.tsx | grep -v 'scouterId\|scouter\b\|r.scouter\|{ id:' | sed 's/$/ enqueue without an author (shared phones would re-credit the report)/')"
emit D1 "$(grep -rnoE '\b(bg|text|border|ring|from|to)-(gray|slate|zinc|neutral|stone|red|green|blue|yellow|amber|indigo|purple|pink|rose|sky|cyan|teal|lime|orange)-[0-9]{2,3}\b' src/app --include=*.tsx | grep -v 'text-red-400')"
emit D1 "$(grep -rnE '#[0-9a-fA-F]{6}' src/app --include=*.tsx | grep -v '#3ad571\|#283246\|#121826\|#101a14\|#090C12')"
emit D2 "$(grep -rnP '[\x{1F000}-\x{1FAFF}\x{2600}-\x{27BF}]' src --include=*.tsx --include=*.ts)"
emit D2 "$(grep -rn 'lucide\|react-icons\|@mui' src)"
emit D3 "$(grep -rnE "window\.(confirm|alert|prompt)\(|[^.a-zA-Z_]alert\(|[^.a-zA-Z_]confirm\('" src --include=*.tsx)"
emit D4 "$(grep -rn 'fixed inset-0' src/app --include=*.tsx | grep -v primitives/)"
emit D6 "$(grep -rnE '<(button|a|Link)\b[^>]*className=' src/app --include=*.tsx | grep -v focus-ring | grep -v 'primitives/')"
emit D8 "$(grep -rn 'rounded-2xl border border-line' src/app --include=*.tsx | grep -v primitives/card.tsx)"
emit D14 "$(git diff "$BASE" -- src | grep -E '^-.*data-testid' | sed 's/^/diff:0: removed /')"
[ $HITS = 0 ] && echo "review-greps: no hits" && exit 0
echo "review-greps: $HITS hit(s)"; exit 1
