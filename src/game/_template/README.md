# Adding a season

Copy this folder to `src/game/<year>/`, then fill in each file. See `docs/adding-a-season.md`.

Files (same names as `src/game/2026`):
- `scoring.ts` — point constants and ranking-point thresholds.
- `match-form.ts` — the match scouting form (`FormDefinition` with sections per stage).
- `pit-form.ts` — the pit form.
- `schema.ts` — zod schemas + default answers for both forms.
- `derived.ts` — `computeDerived(answers)`: every number analytics, SPR and export use.
- `metrics.ts` — the analytics metric list, summary cards, RP targets.
- `external.ts` — Statbotics / TBA key candidates for the external columns.
- `export.ts` — picklist export columns (keep the header contract ThunderPick expects, or agree a new one).
- `simulate.ts` — plausible answers for demo mode and e2e seeding.
- `index.ts` — assembles `GameConfig` and is registered in `src/game/index.ts`.
