# ThunderScout

FRC Team 2630 (Thunderbolts) scouting app: match scouting (offline-first), pit scouting, team
analytics, match strategy, admin tooling. Same design system and Supabase project as ThunderPick
(`/home/nili/Projects/Picklist FRC`), which will be merged into `src/app/picklist` later.

## Stack
- Next.js 15 App Router, React 19, TypeScript strict, Tailwind 3.4 (tokens in `src/app/globals.css`, copied from ThunderPick: do not restyle).
- Supabase via the **service-role key, server-only** (`src/app/lib/supabase-server.ts`); the browser only calls `/api/*`. RLS on, no policies.
- Auth: team passcode + scouter name → JWT cookie (`src/app/lib/auth`). Admin passcode elevates. `src/middleware.ts` gates routes; `src/app/lib/routes.ts` is the single source of nav + roles.
- Offline: Serwist service worker (`src/app/sw.ts`) + Dexie outbox (`src/app/lib/offline`). QR handoff for phones with no signal.
- Season config lives ONLY in `src/game/<year>/` behind `GameConfig` (`src/game/types.ts`). Never import `@/game/2026` outside `src/game`; use `gameForYear(event.year)`.

## Commands
- `pnpm dev` · `pnpm build` · `pnpm lint` · `pnpm typecheck` · `pnpm test` (vitest) · `pnpm test:e2e` (Playwright, port 3123, real Supabase, `__qa__` fixtures)
- `pnpm db:push` applies `supabase/migrations` (link once with `supabase link`).
- QA on every change: a Stop hook (`.claude/settings.json`) runs `quick-gate.sh` (lint, typecheck, unit; cached) after turns that edit source and asks for `/thunderscout-qa` when UI/API/game code changed or the gate fails. The `thunderscout-qa` skill scopes e2e, rule review and screenshots to the diff. `SKIP_QA_GATE=1` silences the hook. Local Supabase stack: `npx supabase start`; `.env.local` points at it, production values in `.env.prod.local`.
- Docs: `docs/adding-a-season.md`, `docs/deploy.md`.

## Conventions
- UI primitives in `src/app/ui/primitives` are shared with ThunderPick; add new shared components next to them, keep ThunderPick's class patterns (cards `rounded-2xl border border-line/[0.08] bg-surface`, inputs `h-11 rounded-xl`, heroicons only, `.focus-ring`, dialogs become bottom sheets on phones).
- API routes: zod `schema.ts` beside the route, errors `{ message, reason? }`, `export const dynamic = 'force-dynamic'`.
- Tests: role/label selectors first, `data-testid` second; e2e data prefixed `__qa__` and cleaned in global teardown.
- Deploy flow: test locally → PR on GitHub (user amitnili) → Vercel + Supabase.
