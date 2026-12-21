# ThunderScout

FRC Team 2630 (Thunderbolts) scouting app: match scouting (offline-first), pit scouting, team
analytics, match strategy, picklists, admin tooling. ThunderPick (`/home/nili/Projects/Picklist FRC`, retired 2026-12-21,
repo archived) lives on as the `/picklist` tab: same design system. The Supabase project is `thunderscout` (ref `zmvtjmqludccvyvcoubd`,
renamed from `thunderpick`) in the **Thunderbolts** Supabase organization (moved there 2026-12-21).

## Stack
- Next.js 15 App Router, React 19, TypeScript strict, Tailwind 3.4 (tokens in `src/app/globals.css`, copied from ThunderPick: do not restyle).
- Supabase via the **service-role key, server-only** (`src/app/lib/supabase-server.ts`); the browser only calls `/api/*`. RLS on, no policies.
- Auth: every user has a username + personal PIN (scrypt, lockout after 5 tries) → JWT cookie (`src/app/lib/auth`). `ADMIN_PASSCODE` is only for "Set up admin" (bootstrap / recovery). Five roles (`scouter`, `super_scouter`, `lead`, `strategy`, `admin`) map to capabilities in `src/app/lib/auth/permissions.ts`: check `can(role, cap)` / `requireCap(cap)`, never compare role names. `src/middleware.ts` gates routes; `src/app/lib/routes.ts` is the single source of nav + the capability each page needs.
- Assignments are automatic (`src/app/lib/assignments`): `autoAssign` rebuilds unplayed, unlocked slots with equal work and breaks whenever the schedule, users, presence or days off change; cells a lead sets by hand are `locked`.
- Picklists (`src/app/lib/picklist`, `src/app/ui/picklist`, table `event_picklists`, cap `picklist`): a list stores decisions only
  (order, picked / blacklisted, notes, formulas); numbers are joined in the browser from `/api/analytics/event` for the
  chosen stat (`lib/picklist/rows.ts`). Never store metric values in a list. Saves are optimistic (`version`) with a
  three-way merge (`lib/picklist/merge.ts`).
- Offline: Serwist service worker (`src/app/sw.ts`) + Dexie outbox (`src/app/lib/offline`). QR handoff for phones with no signal.
- Season config lives ONLY in `src/game/<year>/` behind `GameConfig` (`src/game/types.ts`). Never import `@/game/2026` outside `src/game`; use `gameForYear(event.year)`.

## Commands
- `pnpm dev` · `pnpm build` · `pnpm lint` · `pnpm typecheck` · `pnpm test` (vitest) · `pnpm test:e2e` (Playwright, port 3123, real Supabase, `__qa__` fixtures)
- `pnpm db:push` applies `supabase/migrations` (link once with `supabase link`).
- QA: a Stop hook (`.claude/settings.json`) runs `quick-gate.sh` (lint, typecheck, unit; cached, seconds) after turns that edit source and blocks only when it fails. The full `/thunderscout-qa` (5-25 min: e2e, rule review, screenshots scoped to the diff) runs per feature before committing: a PreToolUse hook (`pre-commit-qa.sh`) holds `git commit` / `gh pr create` with UI/API files it has not reviewed (`mark-qa-done.sh` records reviewed versions; `[skip qa]` or `SKIP_QA_GATE=1` to bypass). Full mode before a PR, deploy or competition. Local Supabase stack: `npx supabase start`; `.env.local` points at it, production values in `.env.prod.local`.
- Docs: `docs/adding-a-season.md`, `docs/deploy.md`.

## Conventions
- UI primitives in `src/app/ui/primitives` are shared with ThunderPick; add new shared components next to them, keep ThunderPick's class patterns (cards `rounded-2xl border border-line/[0.08] bg-surface`, inputs `h-11 rounded-xl`, heroicons only, `.focus-ring`, dialogs become bottom sheets on phones).
- API routes: zod `schema.ts` beside the route, errors `{ message, reason? }`, `export const dynamic = 'force-dynamic'`.
- Tests: role/label selectors first, `data-testid` second; e2e data prefixed `__qa__` and cleaned in global teardown.
- Deploy flow: test locally → PR on GitHub (`FRC-Thunderbolts2630/thunderscout`, **public**: never commit secrets) → merge to `main` deploys
  to Vercel (Thunderbolts account) automatically. Migrations: `pnpm db:push` (Supabase `thunderscout`, Thunderbolts org).
