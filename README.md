# ThunderScout

Scouting app for FRC Team 2630 (Thunderbolts): offline-first match scouting, pit scouting, team analytics,
match strategy, picklists (merged from [ThunderPick](https://github.com/FRC-Thunderbolts2630/ThunderPick), now under `/picklist`)
and admin tooling.

## Run it locally
```bash
pnpm install
npx supabase start            # local Postgres + API (Docker); applies supabase/migrations
cp .env.example .env.local    # fill SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY from `npx supabase status`, set ADMIN_PASSCODE + AUTH_SECRET
pnpm dev
```
First run: on the login screen choose **Set up admin**, enter `ADMIN_PASSCODE`, pick a username and a PIN (6+ digits).
Then add everyone in **Manage → Users** with a role (scouter, super scouter, lead scouter, drive team / strategy, admin);
each person chooses their own PIN the first time they sign in. Leads and admins can reset a PIN.
Add an event in **Admin → Event**: from The Blue Alliance (needs `TBA_API_KEY`), manual (paste a schedule), or a
**demo** built from any past TBA event with simulated scouting data. Manual events can also be simulated.

## Checks
```bash
pnpm lint && pnpm typecheck && pnpm test     # unit (vitest)
pnpm test:e2e                                 # Playwright against the local Supabase stack, cleans its __qa__ data
NEXT_DIST_DIR=.next-qa pnpm build             # production build (emits the service worker)
```

## Deploy
- Supabase: `supabase link --project-ref <ref>` (project `thunderscout`, Thunderbolts organization) then `pnpm db:push`.
- Vercel: set the variables from `.env.example`. Supabase (`pg_cron`) calls `/api/cron/sync` every 10 minutes; see `docs/deploy.md`.

## Where things are
- `src/game/<year>/` season config (form, scoring, derived metrics, analytics metrics). See `docs/adding-a-season.md`.
- `src/app/lib/offline/` IndexedDB outbox + sync engine; `src/app/sw.ts` service worker; `src/app/lib/qr/` QR handoff.
- `src/app/lib/analytics/` aggregates, prediction, SPR, coverage; `src/app/lib/assignments/` generator.
- `src/app/ui/primitives/` shared UI primitives (from ThunderPick's design system).
- `src/app/lib/picklist/`, `src/app/ui/picklist/`: the picklist (decisions stored in `event_picklists`, numbers from analytics).
