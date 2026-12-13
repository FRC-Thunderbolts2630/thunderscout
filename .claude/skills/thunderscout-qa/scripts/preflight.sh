#!/usr/bin/env bash
# Checks everything the ThunderScout QA run needs, without printing secrets.
set -u
STATIC=0; [ "${1:-}" = "--static-only" ] && STATIC=1; [ "${QA_SKIP_E2E:-0}" = "1" ] && STATIC=1
ok=1
pass() { echo "  ok    $1"; }
fail() { echo "  FAIL  $1"; ok=0; }
echo "ThunderScout QA preflight"
[ -f package.json ] && grep -q '"test:e2e"' package.json && pass "repo root" || fail "run from the repo root"
if [ -f .env.local ]; then
  for v in SUPABASE_URL SUPABASE_SERVICE_ROLE_KEY AUTH_SECRET TEAM_PASSCODE ADMIN_PASSCODE; do
    grep -qE "^${v}=.+" .env.local && pass "$v set" || fail "$v missing in .env.local"
  done
  grep -qE "^SUPABASE_URL=http://127.0.0.1" .env.local && pass "SUPABASE_URL points at the local stack" || fail "SUPABASE_URL is not the local stack (e2e must not run against production)"
else
  fail ".env.local not found"
fi
[ -d node_modules/@playwright/test ] && pass "@playwright/test installed" || fail "run pnpm install"
command -v google-chrome >/dev/null 2>&1 && pass "Google Chrome found" || fail "Google Chrome not found"
[ -f e2e/fixtures/schedule.tsv ] && pass "fixture schedule.tsv" || fail "e2e/fixtures/schedule.tsv missing"
if [ $STATIC = 1 ]; then echo "  info  static-only: skipping Supabase stack and dev server checks"; else
if curl -s -o /dev/null -m 3 http://127.0.0.1:54321/rest/v1/; then pass "local Supabase stack up"; else fail "local Supabase not running (npx supabase start)"; fi
port=${QA_PORT:-3123}
if curl -s -o /dev/null -m 3 "http://localhost:$port/api/health"; then pass "dev server on :$port"; else echo "  info  no server on :$port yet; Playwright will start pnpm dev"; fi
fi
[ $ok = 1 ] && echo "preflight passed" || { echo "preflight FAILED"; exit 1; }
