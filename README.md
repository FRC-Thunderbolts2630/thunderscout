# ThunderScout

Scouting app for FRC Team 2630 (Thunderbolts): offline-first match scouting, pit scouting, team analytics,
match strategy and admin tooling, in the same design system as [ThunderPick](https://github.com/FRC-Thunderbolts2630/ThunderPick)
(which will move into this repo under `/picklist`).

## Run it locally
```bash
pnpm install
npx supabase start            # local Postgres + API (Docker); applies supabase/migrations
cp .env.example .env.local    # fill SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY from `npx supabase status`, set passcodes + AUTH_SECRET
pnpm dev
```
Sign in with the team passcode, pick a name. Unlock admin with the admin passcode (Settings or any admin page).
Add an event in **Admin → Event**: from The Blue Alliance (needs `TBA_API_KEY`), manual (paste a schedule), or a
**demo** built from any past TBA event with simulated scouting data. Manual events can also be simulated.

## Checks
```bash
pnpm lint && pnpm typecheck && pnpm test     # unit (vitest)
pnpm test:e2e                                 # Playwright against the local Supabase stack, cleans its __qa__ data
NEXT_DIST_DIR=.next-qa pnpm build             # production build (emits the service worker)
```

## Deploy
- Supabase: `supabase link --project-ref <ref>` (the ThunderPick project) then `pnpm db:push`.
- Vercel: set the variables from `.env.example`; `vercel.json` schedules `/api/cron/sync` every 10 minutes.

## Where things are
- `src/game/<year>/` season config (form, scoring, derived metrics, export). See `docs/adding-a-season.md`.
- `src/app/lib/offline/` IndexedDB outbox + sync engine; `src/app/sw.ts` service worker; `src/app/lib/qr/` QR handoff.
- `src/app/lib/analytics/` aggregates, prediction, SPR, coverage; `src/app/lib/assignments/` generator.
- `src/app/ui/primitives/` shared with ThunderPick (keep identical).
