# Change routing: path → area → tests → screenshots

`scripts/changed-areas.sh` implements this table (first match wins). ALL = auth + scout + admin + game specs.
The `phone` Playwright project is added whenever the scout spec is selected (one extra test).

| Path pattern | Area | e2e specs | Screenshot targets |
|---|---|---|---|
| `src/app/lib/{gamification,shift-plan,hooks/use-scouter-stats}`, `ui/game/**`, `ui/scout/shift-*`, `(app)/leaderboard/**`, `api/scouters/stats` | scouter-game | game | home, leaderboard, phone-home, scouters |
| `src/game/**` | game | scout, admin, picklist | scout, teams, team, picklist, pitform, phone-pregame…phone-review |
| `src/app/{lib,ui}/picklist/**`, `src/app/(app)/picklist/**`, `src/app/api/picklists/**`, `lib/db/picklists.ts` | picklist | picklist, roles, responsive | picklists, picklist, phone-picklist |
| `src/app/lib/offline/**`, `src/app/sw.ts`, `(app)/uploads/**`, `public/offline.html`, `ui/scout/submitted-view.tsx` | offline (+ offline suite) | scout, qr | uploads, phone-home, phone-review |
| `src/app/lib/qr/**`, `ui/scout/qr-*.tsx`, `ui/admin/scan-admin.tsx`, `(app)/admin/scan/**` | qr (+ offline suite) | qr | uploads, phone-review |
| `(app)/scout/{slot,[matchKey]}/**`, `(app)/pit/{team,[team]}/**` | scout-shell (+ offline suite) | scout, qr | phone-pregame, pitform |
| `playwright.offline.config.ts`, `e2e/offline/**` | e2e-offline (+ offline suite) | none | none |
| `src/app/lib/analytics/**`, `lib/hooks/use-event-analytics.ts` | analytics | admin | teams, team, preview, drive, spr, coverage |
| `src/app/lib/assignments/**`, `lib/db/availability.ts` | assignments | roles, game | assignments, scouters, board, home |
| `src/app/lib/auth/**`, `src/middleware.ts`, `(auth)/**`, `lib/routes.ts`, `api/admin/scouters/**` | auth | auth, roles | phone-login, settings, admin, scouters, phone-home-lead, phone-home-strategy, phone-home-admin |
| `src/app/ui/home/**`, `(app)/page.tsx`, `(app)/admin/board/**`, `lib/hooks/use-board.ts`, `api/admin/{board,availability}/**` | role-home | roles | home, board, phone-home, phone-home-lead, phone-home-strategy, phone-home-admin |
| `src/app/api/<seg>/**` | api:<seg> | auth→auth · admin→admin+auth · analytics→admin+match+picklist · reports, events→scout · scouters→auth · pit, photos, cron, health→none (note) | by route: analytics→teams,team,preview,picklist; admin/events,sync→event; admin/scouters,settings→scouters; admin/assignments→assignments; admin/coverage→coverage; admin/spr→spr; admin/reports→flags; reports→scout,uploads; events→home,scout; pit→pit,pitform; photos→pitform; auth,scouters→phone-login |
| `src/app/ui/primitives/**`, `src/app/globals.css`, `tailwind.config.ts`, `ui/fonts.ts` | primitives | ALL | every target |
| `src/app/ui/form/**` | form | scout | phone-pregame…phone-review, pitform |
| `src/app/ui/scout/**`, `(app)/scout/**` | scout | scout, qr | scout, phone-home, uploads, phone-* form stages |
| `src/app/ui/pit/**`, `(app)/pit/**` | pit (no e2e; note) | none | pit, pitform |
| `src/app/ui/analytics/**`, `ui/table/**`, `(app)/{teams,matches,drive-team,compare}/**` | analytics-ui | admin, match | teams, team, matches, preview, drive |
| `src/app/ui/admin/<x>-admin.tsx`, `(app)/admin/<x>/page.tsx` | admin-ui | admin | that page; `admin/page.tsx`→admin; `admin/layout.tsx`→all admin pages |
| `src/app/ui/shell/**`, `(app)/layout.tsx`, `src/app/layout.tsx`, `providers.tsx` | shell | ALL | home, phone-home, settings, admin, scout |
| other `(app)/**/page.tsx` | pages | auth | home / settings / phone-home |
| other `src/app/lib/**` (db, integrations, demo, bundle, schedule) | lib | ALL | by subdir (db/reports→scout,uploads,flags; db/events,matches→event,matches; db/scouters→scouters; db/assignments→assignments; integrations,demo→event; else home) |
| `e2e/<name>.spec.ts` | e2e | that spec | none |
| `e2e/{helpers,seed,global-*}.ts`, `e2e/fixtures/**` | e2e | ALL | none |
| `e2e/tools/**` | e2e-tools (note) | none | none |
| `supabase/migrations/**` | migrations (note: db reset first) | ALL | none |
| package.json, pnpm-lock.yaml, tsconfig.json, next.config.mjs, postcss.config.mjs, playwright.config.ts, vercel.json | config | ALL | none |
| vitest.config.ts, .eslintrc.json, .env.example | config | none | none |
| docs/**, README.md, CLAUDE.md, .claude/** | docs | none | none |
| anything else | other → listed under `unmapped` | | |

Checklists: `design` when any changed file matches `src/app/(ui|(app)|(auth))/**/*.tsx`, `globals.css` or `tailwind.config.ts`; `architecture` when anything under `src/`, `e2e/`, `supabase/migrations/` or a config file changed; `both` when both.

## e2e specs and their tests
- `e2e/auth.spec.ts`: username + PIN sign-in, first-login PIN choice, wrong PIN · lockout after 5 tries and reset by a lead · API enforces session and each role (lead cannot touch admin accounts) · role change applies on refresh.
- `e2e/picklist.spec.ts`: picklist API (event lists, version conflict 409, numbers refused, admin / super scouter / strategy only) · build a list: best-first seed, move, pick, notes and formula columns survive a reload @phone · Average→Max changes numbers not order, shared with Teams · two people edit at once and both edits survive · roles (super scouter yes, scouter and lead no).
- `e2e/roles.spec.ts`: scouter sees team analytics but not picklist/management · strategy, lead and admin homes · automatic fair assignment, hand-set (locked) cells survive a rebalance, leaving the event frees slots.
- `e2e/scout.spec.ts`: pick a match, count, submit, and the report reaches the server with derived points · no-show short-circuits the form · offline: the report waits in the outbox and syncs when back online @phone (the only phone-project test).
- `e2e/qr.spec.ts` (dev server; "scan" = paste the code text the camera would read): generate a QR with no signal · a big set becomes several cycling codes with prev/next · QR made later after a reload (no screenshot needed) · QR shown automatically on the Saved screen offline @phone, and after 10 s when the upload is stuck · Home "Show QR for a lead" card · lead scans, stores, uploads credited to the scouter, shows a confirmation; scouter scans it ("Lead has it"); server ends with exactly one report · lead scanning offline keeps reports through a reload · partial set and foreign text store nothing · a scouter cannot relay (`qr_requires_lead`) · pit report QR has no photos · shared phone keeps reports with their author and sign-out warns.
- `e2e/offline/offline.spec.ts` (`pnpm test:e2e:offline`: production build in `.next-qa` on :3124 with the real service worker; `playwright.offline.config.ts`): a slot never opened opens offline, is saved and uploads later @phone · cold reloads of home, uploads, a slot, a pit page and the match list with no signal · QR made later offline · an upload cut off mid-way is retried · a request that never answers times out (20 s) · lead scanner opens offline and keeps scans until signal · old slot links redirect.
- `e2e/admin.spec.ts`: event page lists the seeded event, matches page shows the schedule · scouters page toggles presence and locks the roster.
- `e2e/game.spec.ts`: home shows my next match, the break between assignments, and XP after a report (shift card, break timeline, +XP, leaderboard).
- Seeding: `e2e/seed.ts` creates a `__qa__` manual event from `e2e/fixtures/schedule.tsv` (+ simulate). `global-setup/teardown` delete every `__qa__` event and scouter.

## Screenshot targets (`e2e/tools/screenshots.spec.ts`, `SHOTS=1 SHOT_ONLY=a,b SHOT_DIR=<dir>`)
home, scout, matches, teams, team (2630), drive, pit, pitform (2630), admin, event, scouters, assignments, coverage, spr, flags, picklists, picklist (one list), uploads, settings, preview (Q3), phone-home, phone-login, phone-pregame, phone-auto, phone-teleop, phone-endgame, phone-post, phone-review (390×844).

## Coverage gaps worth knowing
No e2e for: pit scouting beyond saving one report (qr.spec), the camera itself (the codec is unit-tested with real QR images), compare, dragging picklist rows with the mouse (moves are tested through the row menu), match preview page, scout/submitted deep link, and the API routes assignments/*, coverage, reports/[id], recompute, relink, settings, spr, sync, analytics/*, photos/*, pit, scouters, cron/sync. Those areas are screenshot-plus-manual; say so under "Skipped and why".

## Responsive (desktop and phone)
Any change to UI code (`src/app/ui/**`, `(app)/**`, `(auth)/**`, `globals.css`, `tailwind.config.ts`) adds
`e2e/responsive.spec.ts` with both projects, and every desktop screenshot target gets its phone twin
`phone-<name>` (390×844). The phone project also runs whenever a spec with `@phone` tests is selected
(auth, scout, qr, roles, analytics, match, responsive).

## Offline suite (plan field `offline_e2e`)
`needed` is true when the change touches offline, qr, scout-shell, auth (middleware, routes), shell,
primitives, config (next.config.mjs, package.json) or the offline suite itself; `because` lists the
areas. It always runs in full mode and before a competition. It builds into `.next-qa`, so a running
`pnpm dev` survives; `QA_OFFLINE_SKIP_BUILD=1` reuses the last build when only tests changed.
