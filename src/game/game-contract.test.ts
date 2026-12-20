import { describe, expect, it } from 'vitest';
import { GAMES } from './index';
import type { Element, FormDefinition } from './types';
import { dataColumns } from '@/app/lib/picklist/rows';
import { fieldKey } from '@/app/lib/picklist/fields';

/*
 * Invariants every registered season must satisfy. Adding a season = copying
 * src/game/_template and making this suite pass.
 */
const elementsOf = (f: FormDefinition): Element[] => f.sections.flatMap(s => [...s.elements]);

for (const [year, game] of Object.entries(GAMES)) {
    describe(`game ${year} (${game.name})`, () => {
        const matchEls = elementsOf(game.matchForm);
        const pitEls = elementsOf(game.pitForm);

        it('has the year it is registered under', () => {
            expect(game.year).toBe(Number(year));
        });

        it('has unique element ids in each form', () => {
            for (const els of [matchEls, pitEls]) {
                const ids = els.map(e => e.id);
                expect(new Set(ids).size).toBe(ids.length);
            }
        });

        it('groups every match section into a stage', () => {
            for (const s of game.matchForm.sections) expect(s.stage, `section ${s.id}`).toBeDefined();
        });

        it('declares a no-show checkbox and required answers that exist in the form', () => {
            expect(matchEls.find(e => e.id === game.noShowId)?.type).toBe('checkbox');
            for (const id of game.requiredAnswers) expect(matchEls.some(e => e.id === id), `required ${id}`).toBe(true);
        });

        it('default answers parse with the schema and derive without NaN', () => {
            const parsed = game.answersSchema.parse(game.defaultAnswers);
            const d = game.computeDerived(parsed);
            for (const [k, v] of Object.entries(d)) expect(Number.isFinite(v), `derived ${k}`).toBe(true);
            expect(game.pitSchema.parse(game.defaultPit)).toBeTruthy();
        });

        it('metrics, summary cards, RP targets and the prediction metric point at derived keys', () => {
            const d = game.computeDerived(game.answersSchema.parse(game.defaultAnswers));
            const keys = new Set(Object.keys(d));
            expect(keys.has(game.predictionMetric)).toBe(true);
            for (const m of game.metrics) {
                expect(keys.has(m.key), `metric ${m.key}`).toBe(true);
                if (m.onlyWhen) expect(keys.has(m.onlyWhen), `onlyWhen ${m.onlyWhen}`).toBe(true);
            }
            for (const c of game.summaryCards) expect(keys.has(c.metric), `card ${c.key}`).toBe(true);
            for (const r of game.rpTargets) expect(keys.has(r.metric), `rp ${r.key}`).toBe(true);
            const metricKeys = game.metrics.map(m => m.key);
            expect(new Set(metricKeys).size).toBe(metricKeys.length);
        });

        it('simulates valid answers that pass the schema', () => {
            let seed = 42;
            const rng = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
            for (let i = 0; i < 200; i++) {
                const a = game.simulate({ strength: rng(), expectedPoints: 20 + rng() * 80 }, rng);
                expect(() => game.answersSchema.parse(a)).not.toThrow();
            }
        });

        it('picklist column names are unique and never clash with the fixed columns', () => {
            const names = dataColumns(game).map(c => c.name);
            expect(new Set(names.map(fieldKey)).size, names.join(', ')).toBe(names.length);
            for (const n of names) expect(['picklistorder', 'teamnumber', '_nickname']).not.toContain(fieldKey(n));
            for (const card of game.summaryCards) expect(game.metrics.some(m => m.key === card.metric), card.key).toBe(true);
        });

        it('officialScore subtracts fouls from the official total', () => {
            expect(game.officialScore({ totalPoints: 100, foulPoints: 8 })).toBe(92);
            expect(game.officialScore({})).toBeNull();
        });
    });
}
