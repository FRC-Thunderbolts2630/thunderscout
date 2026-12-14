# Architecture and product rules (review the diff, not the repo)

How to use: run `scripts/review-greps.sh` (it runs every grep below) and keep only hits on files in the
change (`git diff --name-only`). A hit elsewhere is **pre-existing**: mention it once in the report,
marked pre-existing, and never let it change the verdict. Baselines recorded on 2026-12-13 are listed
so they are not re-reported.

Why these rules exist: the app has one place for season logic so 2027 is a new folder, not a rewrite;
the service-role Supabase key must never reach a browser bundle; every API route is its own guard
because middleware is defence in depth; phones at venues have no signal, so the scouting form may
not depend on the network; the e2e suite runs against a shared database and must leave nothing behind.

| # | Rule (source) | Check | Baseline / notes |
|---|---|---|---|
| A1 | Season code only through `gameForYear()`; never import `@/game/2026` outside `src/game` (CLAUDE.md, docs/adding-a-season.md) | `grep -rn "@/game/2026" src --include=*.ts --include=*.tsx \| grep -v "^src/game"` | `src/app/lib/analytics/analytics.test.ts:6` uses `game2026` as a test fixture: acceptable, say so. Production code must be clean (the export builder used to violate this; fixed by `GameConfig.extendedExportColumns`). |
| A2 | Service-role Supabase, `lib/db/*`, `lib/auth/session` and `lib/analytics/event-analytics` are server-only; never imported from a `'use client'` file; every `getSupabase()` caller imports `'server-only'` | `grep -rl "'use client'" src \| xargs grep -ln "supabase-server\|@/app/lib/db/\|@/app/lib/auth/session\|event-analytics'"` → empty; `grep -rn "SUPABASE_SERVICE_ROLE_KEY\|NEXT_PUBLIC_SUPABASE" src` → only `supabase-server.ts`; `grep -rL "server-only" $(grep -rl "getSupabase()" src/app/lib src/app/api)` → only route.ts files (routes are server by construction) | empty today |
| A3 | Every `route.ts` calls `requireSession()` or `requireCap(cap)` itself | `for f in $(find src/app/api -name route.ts); do grep -qE "requireSession\|requireCap\|getSession" "$f" \|\| echo "$f"; done` | allowlist: `health`, `cron/sync` (CRON_SECRET bearer), `auth/{login,bootstrap,logout}`, `qa/event` (test-only, refuses in production and for non-__qa__ events); `auth/{me,set-pin}` use `getSession` |
| A4 | Roles are checked by capability only (`lib/auth/permissions.ts`): `/api/admin/{events,sync,settings}` → `requireCap('manageEvent')`, other `/api/admin/*` → `requireCap('manageScouting')`, `/api/export/*` → `requireCap('strategy')`, `/api/analytics/*` → `requireSession()` (scouters read team analytics). User-management routes also call `canManageUser` (only an admin touches admin accounts or grants the admin role). `/api/reports/batch` accepts QR rows only with `manageScouting`. Never compare `role === '...'` outside `permissions.ts`; new pages get a `cap` in `lib/routes.ts` | `grep -L "requireCap(" $(find src/app/api/admin src/app/api/export -name route.ts)`; `grep -rnE "role (===\|!==) '" src/app` | empty today. `requiredCap()` in the middleware also returns 403 at runtime, so a missing `requireCap` is defence-in-depth; a wrong capability (for example `manageScouting` on an event route) is a real hole. |
| A5 | `export const dynamic = 'force-dynamic'` in every route | `grep -L "force-dynamic" $(find src/app/api -name route.ts)` | empty today |
| A6 | Request bodies go through `parseBody(request, schema)` with a zod `schema.ts` beside the route (or its parent); no bare `request.json()` outside `api-helpers.ts` | `grep -ln "request\.json()" $(find src/app/api -name route.ts)` → empty; for each dir with POST/PUT: `schema.ts` in the dir or its parent | `admin/settings` and `admin/sync` reuse `../events/schema.ts`; `photos` POST is multipart (formData), `simulate`/`recompute`/`relink` take no body |
| A7 | Error shape `{ message, reason? }` via `jsonError` / `authErrorResponse` / `serverError` | `grep -rn "NextResponse.json({ *error" src/app/api` → empty | |
| A8 | A new page is registered in `ROUTES` (`src/app/lib/routes.ts`) and admin pages fall under `ADMIN_PATH_PREFIXES`; `(app)/admin/layout.tsx` wraps admin pages in `RequireRole` | compare new `src/app/(app)/**/page.tsx` with `grep -n "path:" src/app/lib/routes.ts` | |
| A9 | The match form and form components never need the network: data from `useBundle()` (IndexedDB cache), submit via `enqueue()` to the outbox. `api(`/`fetch(` allowed only in `lib/offline/sync-engine.ts`, `ui/scout/submitted-view.tsx`, `(app)/uploads`, `pit-form` (reads the server copy, tolerates failure) | `grep -n "api(\|fetch(" src/app/ui/scout/match-form.tsx src/app/ui/form/*.tsx "src/app/(app)/scout/"**/*.tsx` → empty | |
| A10 | e2e creates only `__qa__`-prefixed data (`qaName()`), and `cleanupQa()` in `e2e/helpers.ts` deletes every entity type a spec creates; `trackConsoleErrors` stays strict (401/403 are the only tolerated resource errors) | `grep -n "scouterName: '\|name: '" e2e/*.spec.ts \| grep -v qaName` → empty | |
| A11 | Season words outside `src/game` (heuristic, nit): fuel, climb, tower, hub | `grep -rniE "\b(fuel\|climb\|tower)\b" src/app --include=*.ts --include=*.tsx -l` | expect only generic UI reading labels from the form definition; a new hard-coded season word in `src/app` is a nit, in `src/app/lib/analytics` or `export` a rule violation |
| A12 | Secrets: nothing secret under `NEXT_PUBLIC_`; `.env*` never in the diff; scripts never print env values | `git diff --name-only \| grep -E "^\.env"` → empty | |
| A13 | Shared primitives keep rendering what callers pass (`role`, `aria-*`, `data-*`, `className`); removing a prop from a primitive is a regression for every caller | when the diff touches `src/app/ui/primitives/*`, `grep -rn "<Primitive " src/app` for each changed prop and list affected callers (e.g. `SyncBadge` passes `role="status"` to `Pill`) | |
| A14 | React state: no `setState` of another hook inside a state updater (React 19 warns "Cannot update a component while rendering a different component"); refs for latest values in callbacks | read the diff for `setX(prev => { setY(...)` patterns | fixed once in match-form; keep it out |
| A15 | Tests never change the team-wide active event: people use the same local database while tests run, and a switched active event shows them a 12-match test event. Tests use `seedEvent()` (per-test cookie `ts_qa_event`, server `lib/qa-event.ts`); no `setActive: true` and no `active_event_id` writes in `e2e/` except the restore safety net in `helpers.ts` | `grep -rn "setActive: true\|active_event_id" e2e/ \| grep -v 'e2e/helpers.ts'` | empty today |

## Worked example (A1)

Finding shape to copy:

| severity | where | what | fix |
|---|---|---|---|
| rule violation | src/app/lib/export/picklist-csv.ts:5 | imports `extendedColumns` from `@/game/2026/export` outside `src/game` (CLAUDE.md: season config only behind `GameConfig`); line 19 guards it with `game.year === 2026`, proving the coupling | add `extendedExportColumns?: readonly ExportColumn[]` to `GameConfig` (`src/game/types.ts`), export it from `src/game/2026/index.ts`, use `game.extendedExportColumns ?? []` here; drop the import and the year check |

When the diff did not touch the line, mark it "pre-existing" and keep it out of the verdict.
