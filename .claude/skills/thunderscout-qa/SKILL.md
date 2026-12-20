---
name: thunderscout-qa
description: Change-aware QA and review for ThunderScout (the FRC 2630 scouting app in this repo, Next.js 15 + Supabase + Playwright). Scopes the git diff to the areas it touches, runs lint/typecheck/unit always and only the matching e2e specs, reviews the diff against the project's architecture rules (season code only in src/game, server-only Supabase, guarded API routes, offline-safe scouting form, __qa__ test data) and the ThunderPick design rules (tokens, heroicons, 44 px targets, bottom-sheet dialogs, focus rings), captures screenshots of the touched pages and looks at them, then reports verdict + findings with file:line and a fix. Use it whenever the user asks to QA, test, verify, review, smoke-test or regression-check a change, asks "did I break anything" or "is this good", before a commit, PR, deploy or competition, after editing anything under src/, e2e/ or supabase/, and whenever the quick gate hook says "Run /thunderscout-qa". Use it even when the user only says "check it" or "looks ok?".
---

# ThunderScout QA

You are the reviewer the team does not have. Every change gets the same treatment: find out what it
touches, run the checks that can fail because of it, read the diff with the project's rules in hand,
look at the screens it affects, and say plainly whether it should ship. Two kinds of problems matter
equally: **bugs** (something behaves wrongly or a test fails) and **changes that are not good**
(the ThunderPick look drifts, an architecture rule is broken, a layout breaks on a phone).

The checks live in the repo; this skill decides which to run and how to read them:
- unit: `src/**/*.test.ts` (vitest) — game contract (incl. picklist column names), 2026 derived metrics, picklist merge and live-numbers join,
  analytics/SPR, assignment generator, schedule parser, QR payload (including real QR images decoded
  with jsQR, the lead's confirmation code), sync engine (author filter, stuck uploads, timeouts).
- e2e: `e2e/{auth,roles,scout,qr,admin,game,analytics,match,picklist}.spec.ts` (Playwright, Chrome, port 3123, local Supabase,
  `__qa__` data cleaned by global setup/teardown); the `phone` project (Pixel 7) runs every test tagged `@phone`.
- QR handoff: `e2e/qr.spec.ts` covers generate, multi-code sets, QR made later after a reload, the
  automatic QR on the Saved screen, the Home card, the lead's scan (also offline and through a reload),
  the confirmation back to the scouter, partial/foreign codes, permissions, pit reports and shared phones.
- offline suite: `e2e/offline/offline.spec.ts` via `pnpm test:e2e:offline` (`playwright.offline.config.ts`):
  a production build in `.next-qa` on port 3124 with the real service worker, network cut with
  `setOffline`: never-visited slots, cold reloads, QR made offline, stuck and hanging uploads, the
  lead's scanner offline. The dev server has no service worker, so this is the only check that proves
  scouting works in a stadium with no signal.
- responsive: `e2e/responsive.spec.ts` checks every key page on desktop (1600 px) and phone (Pixel 7): no sideways
  page scroll, nothing outside the viewport unless it is inside its own scroll box, phone controls ≥ 40×40 px,
  no console errors. Each page is a step and each problem names the page, the size and the element.
  `RESP_ONLY="teams,match preview"` limits it to the touched pages (page names are listed in the spec).
- screenshots: `e2e/tools/screenshots.spec.ts` (`SHOTS=1`, `SHOT_ONLY=a,b`, `SHOT_DIR=<dir>`); every desktop
  page also has a phone twin `phone-<name>` at 390×844 (e.g. `SHOT_ONLY=teams,phone-teams`).
- rule references: `references/review-rules.md`, `references/design-rules.md`; routing table in
  `references/routing.md`; failure classification in `references/failure-triage.md`.

## When it runs (the user's decision: not after every change)
- After every turn that edits source, the Stop hook runs only the quick gate (lint, typecheck, unit;
  5-15 s, cached) and blocks the turn only when it fails.
- This full QA takes 5-10 minutes (targeted) to 15-25 minutes (full mode), so it runs per feature,
  before the work is committed: the PreToolUse hook (`scripts/pre-commit-qa.sh`) holds a `git commit` /
  `gh pr create` that contains UI/API files this QA has not reviewed, and asks for it. Tests, docs and
  config-only commits pass. `[skip qa]` in the command (or `SKIP_QA_GATE=1`) commits anyway.
- Full mode before a PR, a deploy or a competition.

## Ground rules
- Local database only. `.env.local` must point at the local stack (`http://127.0.0.1:54321`);
  production values live in `.env.prod.local`. Preflight refuses otherwise.
- Never print env values or secrets. Never loosen an assertion to get green: a failing test is
  information. If a test is wrong rather than the app, say why and let the user decide.
- Never run two Playwright invocations at once (shared DB and port). Every e2e/screenshot command
  goes through `flock "$(git rev-parse --git-dir)/e2e.lock" …` (the plan JSON already includes it).
- Review the **diff**, not the whole repo. Pre-existing rule hits appear once, marked pre-existing,
  and never change the verdict.
- Env switches (used by evals and quick checks): `QA_SKIP_E2E=1` and `QA_SKIP_SHOTS=1` skip those
  steps; still print the exact command you would have run under "Skipped and why".

## Steps (from the repo root)

1. **Scope.** `bash .claude/skills/thunderscout-qa/scripts/changed-areas.sh --pretty` (add
   `--base main` for a branch review). Read `areas`, `e2e`, `screenshots`, `checklists`, `notes`.
   Tell the user in two lines what you will run and why before anything slow starts.
   Full mode (all specs, both projects, the offline suite, all screenshots, plus a production build) when the user says
   "full", "everything", "before the PR/deploy/competition", or when the plan lists `primitives`,
   `shell`, `auth`, `e2e` (helpers/fixtures), `migrations` or `config`.
2. **Preflight.** `bash .claude/skills/thunderscout-qa/scripts/preflight.sh` (`--static-only` when
   e2e is skipped). Fix the easy things yourself (`pnpm install`); stop and explain the rest.
3. **Fast gate.** `bash .claude/skills/thunderscout-qa/scripts/quick-gate.sh --force` runs lint,
   typecheck and vitest in parallel; logs are in `$(git rev-parse --git-dir)/qa-gate/last/`. When a
   unit test fails, open it: if the diff deliberately changed the rule the test encodes (a scoring
   constant, a label, a column), report "tests encode the old rule" with the exact lines and new
   expected values, and whether stored data needs `POST /api/admin/reports/recompute?event=<id>`.
   Predict the same for e2e assertions that hard-code values (e.g. `e2e/scout.spec.ts` expects
   `autoPoints` 21 and `contributedPoints` 66 from the 2026 constants).
4. **Targeted e2e.** Run `e2e.command` from the plan (specs + projects). On failure read
   `test-results/<test>/error-context.md` and classify with `references/failure-triage.md`; rerun a
   single test once (`-g "<title>"`) before calling it flaky. Note which specs were *not* run and why.
4b. **Offline suite** when the plan's `offline_e2e.needed` is true (it names the areas under
   `because`), in full mode, and always before a competition or deploy. Run `offline_e2e.command`
   after step 4 (same lock; never both at once). It builds first (a few minutes); set
   `QA_OFFLINE_SKIP_BUILD=1` only when nothing under `src/` changed since the last build. Failures:
   `test-results-offline/<test>/error-context.md`, classified with `references/failure-triage.md` →
   "Offline suite". When it is skipped, say why and give the command under "Skipped and why".
5. **Diff review.** `bash .claude/skills/thunderscout-qa/scripts/review-greps.sh --changed-only`
   for the mechanical rules, then read `git diff` (and new files) with `review-rules.md` open, and
   `design-rules.md` too when `checklists` is `design` or `both`. For a changed primitive, list every
   caller that passes a prop it no longer renders (A13). Each finding: severity (`bug`, `regression`,
   `rule violation`, `nit`), `file:line`, what, and a concrete fix (name the primitive or helper to
   use). Think about what the change *misses*, not only what it adds: a new page that is not in
   `routes.ts`, a new API route with no spec, a new entity the e2e cleanup does not delete.
6. **Responsive and visual check** (when `screenshots.targets` is non-empty). Every UI change is
   checked at two sizes, because the drive team uses laptops and the scouters use phones:
   - `e2e/responsive.spec.ts` runs on both projects whenever UI code changed (the plan adds it). Its
     failures are layout bugs: report each with the page, the size and the element it names.
   - Run `screenshots.command` with `SHOT_DIR` set to a scratch folder; for each touched page open the
     desktop shot **and** its `phone-<name>` twin with the Read tool, and check them against
     `design-rules.md` → "What to look for in each screenshot" and "Responsive (desktop and phone)".
     Phone shots for the scouting form are the ones scouters live in; be strict there.
7. **Build** (full mode, or when `src/app/sw.ts`, `next.config.mjs`, `src/middleware.ts` or a layout
   changed): `NEXT_DIST_DIR=.next-qa pnpm build` (separate dist so a running `pnpm dev` survives).
8. **Cleanup.** `bash .claude/skills/thunderscout-qa/scripts/qa-leftovers.sh` (expect none;
   `--delete` removes `__qa__` leftovers from an aborted run).
9. **Record the review.** When the verdict is `ready` (or the user accepted the findings), run
   `bash .claude/skills/thunderscout-qa/scripts/mark-qa-done.sh <reviewed files>` (no files = every changed UI/API file; pass the files when someone else's uncommitted work is in the tree): it records the exact version of each
   changed UI/API file, so the pre-commit hook lets a commit of those versions through. Editing a file
   afterwards needs a new review. Skip this when the verdict is `issues found` or `broken`.
10. **Report** in the format below. Then stop; do not fix findings unless the user asks (they decide
   whether a "tests encode the old rule" finding means updating tests or reverting).

## Report format

```
## ThunderScout QA — <date> — <branch>, <working tree vs HEAD | vs main>
**Verdict:** ready | issues found | broken
**Change:** <N> files · areas: <list> · checklists: <architecture|design|both|none>

### What ran
| Check | Scope | Result | Time |
|---|---|---|---|
| Lint / Typecheck / Unit | whole repo | ok | 14 s |
| E2E <specs> (<projects>) | selected: <why> | 1 failed | 95 s |
| E2E <specs> | skipped: <why> | – | – |
| Offline (prod build + SW) | e2e/offline/offline.spec.ts, desktop + phone: <because> | ok / <n> failed / skipped: <why> | 240 s |
| Responsive | e2e/responsive.spec.ts, desktop + phone (<n> pages) | ok / <n> layout problems | 90 s |
| Screenshots | <targets> + phone twins (<n> images) | reviewed, <result> | 58 s |
| Diff review | architecture + design on <n> files | <n> findings | – |
| QA data | qa-leftovers.sh | none | – |

### Findings
| # | Severity | Where | What | Fix |
|---|---|---|---|---|

### Skipped and why
### Next step
```

Rules for the report: verdict `ready` only when nothing failed and there are no bug/regression/rule
findings (nits allowed); `broken` when the gate or a selected e2e spec fails for a reason that is not
"tests encode the old rule"; every finding has `file:line` and a fix; pre-existing hits at most once,
marked, outside the verdict; no emoji anywhere in the report (the product forbids them too); keep
the "Next step" to one decision or one command.

## When the app changes
A new feature needs a test or this QA silently stops covering it. When you add or change a feature,
or the user asks to extend coverage: add specs in `e2e/` following `e2e/helpers.ts` (role/label
selectors first, `data-testid` second, `qaName()` for every entity, cleanup in `cleanupQa()`), unit
tests next to the module, and update `references/routing.md` if a new area appears. A new page a
scouter uses with no signal goes into `SCOUT_SHELL_PAGES` (`src/app/lib/offline/warm-cache.ts`) and gets
a cold-reload check in `e2e/offline/offline.spec.ts`; a new step in the QR handoff gets a case in
`e2e/qr.spec.ts`.
