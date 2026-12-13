---
name: thunderscout-qa
description: Run full QA on ThunderScout (FRC 2630 scouting app, Next.js 15 + Supabase) and report what works and what is broken. Covers lint, type check, production build, the Vitest unit suite (game contract, derived metrics, export columns, analytics, SPR, assignment generator, QR payload) and the Playwright e2e suite in e2e/ (login/roles, offline match scouting, pit, admin event/scouters/assignments/coverage/export) against a local Supabase stack with automatic cleanup of __qa__ data. Use whenever the user asks to QA, test, smoke-test or regression-check ThunderScout, asks "does everything still work", or wants a check before a PR, deploy or competition, even if they don't say "QA".
---

# ThunderScout QA

Runs the app's automated checks, reads the results, and reports them so the reader can decide whether the app is safe to ship.

The checks live in the repo, not in this skill:
- `src/**/*.test.ts` (Vitest): season contract (`src/game/game-contract.test.ts`), 2026 derived metrics and the 27-column picklist export, analytics (aggregate, prediction, SPR), assignment generator, schedule parser, QR payload.
- `e2e/*.spec.ts` (Playwright, installed Google Chrome): `auth` (passcode, name, admin unlock, API 401/403), `scout` (stage form → outbox → server with correct derived points, no-show, offline queue on the phone project), `admin` (event + schedule import + simulate, scouters presence/roster lock).
- `e2e/seed.ts` creates `__qa__` manual events from `e2e/fixtures/schedule.tsv`; `global-setup/teardown` delete every `__qa__` event and scouter.
- `playwright.config.ts` starts `pnpm dev` on port 3123 if needed and runs tests serially (shared database).

## Ground rules
- **Local database.** `.env.local` points at the local Supabase stack (`npx supabase start`); production values live in `.env.prod.local`. Never run the e2e suite against production.
- **Never print secrets.** Check env with the preflight script only.
- **A failing test is information.** Don't loosen assertions; explain the failure instead.

## Steps (from the repo root)
1. `bash .claude/skills/thunderscout-qa/scripts/preflight.sh` — env, deps, Chrome, Supabase stack, dev server.
2. Static: `pnpm lint`, `pnpm typecheck`, `NEXT_DIST_DIR=.next-qa pnpm build` (separate dist so a running `pnpm dev` keeps working).
3. Unit: `pnpm test`.
4. E2E: `pnpm test:e2e` (`--project=desktop` or `--project=phone`, `-g "<title>"` for one area; about 2 minutes).
5. Investigate failures: read `test-results/<test>/error-context.md`, classify app bug / flaky / environment (a stale `.next` cache after switching branches shows up as many unrelated failures: stop the dev server, delete `.next`, restart).
6. `bash .claude/skills/thunderscout-qa/scripts/qa-leftovers.sh` — should report no `__qa__` leftovers (`--delete` removes them).
7. Report with the format below.

## Report format
```
## ThunderScout QA — <date>
**Verdict:** ✅ ready / ⚠️ issues found / ❌ broken
| Check | Result |
|---|---|
| Lint | |
| Type check | |
| Build | |
| Unit (N tests) | |
| E2E auth | |
| E2E match scouting (incl. offline) | |
| E2E admin | |
| QA data cleaned up | |
### Failures
test · expected vs actual · app bug / flaky / environment · file to look at
### Notes
```
