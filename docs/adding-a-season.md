# Adding a new game (season)

Everything game-specific lives in `src/game/<year>/`. Nothing outside that folder knows about fuel,
towers or climbs: the form renderer draws whatever the season declares, analytics iterate
`game.metrics`, export iterates `game.exportColumns`, prediction and SPR read `game.predictionMetric`.

1. Copy `src/game/_template` to `src/game/<year>` (or copy `src/game/2026` as a worked example).
2. Write, in this order:
   - `scoring.ts`: point values and RP thresholds from the game manual.
   - `schema.ts`: zod schema for the match answers (with defaults) and the pit answers; `defaultAnswers`, `defaultPit`.
   - `match-form.ts`: sections with `stage: 'pregame' | 'auto' | 'teleop' | 'endgame' | 'post'`; element types are
     `counter` (quick count), `checkbox`, `segmented` (single choice), `multi`, `rating`, `number`, `text`, `photos`.
     Use `showWhen` for conditional questions and `required: true` for answers scouters must set explicitly.
   - `derived.ts`: pure function answers → numbers. Include a points metric (used for prediction and SPR), per-stage points,
     0/1 flags for rates (no-show, issues, defense...). Multiply scoring by `(1 - noShow)` so a no-show scores zero.
   - `metrics.ts`: the analytics table columns (`agg: mean | rate | max`, `lowerIsBetter`, `onlyWhen`), `summaryCards`, `rpTargets`.
   - `external.ts`: candidate key names for Statbotics EPA breakdown and TBA component OPRs. Unknown keys are reported as
     "unmapped" on the export page and export blank until confirmed against a live sync.
   - `export.ts`: the picklist columns. Keep `Team` first. If ThunderPick's column contract changes for the season, change
     both sides together.
   - `simulate.ts`: generates plausible answers from a `SimProfile` so demo mode and e2e seeding work on day one.
   - `index.ts`: assemble `GameConfig` (`requiredAnswers`, `noShowId`, `predictionMetric`, `officialScore`, `softFlags`, `matchSeconds`).
3. Register the season in `src/game/index.ts` (`GAMES[<year>] = game<year>`).
4. `pnpm test`: `src/game/game-contract.test.ts` checks every registered season (unique ids, required answers exist,
   metrics/cards/RP targets point at derived keys, simulate output passes the schema, export headers unique).
5. Create the event with that year in Admin → Event. Reports store `game_year` and `form_version`, so older events keep
   working with their own season module. `POST /api/admin/reports/recompute?event=<id>` re-derives an event after a fix.
