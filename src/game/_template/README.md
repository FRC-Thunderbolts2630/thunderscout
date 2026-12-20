# Adding a season

Copy this folder to `src/game/<year>/`, then fill in each file. See `docs/adding-a-season.md`.

Files (same names as `src/game/2026`):
- `scoring.ts` — point constants and ranking-point thresholds.
- `match-form.ts` — the match scouting form (`FormDefinition` with sections per stage).
- `pit-form.ts` — the pit form.
- `schema.ts` — zod schemas + default answers for both forms.
- `derived.ts` — `computeDerived(answers)`: every number analytics, SPR and the picklist use.
- `metrics.ts` — the analytics metric list (also the picklist's columns), summary cards, RP targets.
- `external.ts` — Statbotics / TBA key candidates for the external columns.
- `simulate.ts` — plausible answers for demo mode and e2e seeding.
- `index.ts` — assembles `GameConfig` and is registered in `src/game/index.ts`.
