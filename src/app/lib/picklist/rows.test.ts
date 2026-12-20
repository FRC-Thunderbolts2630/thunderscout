import { describe, expect, it } from 'vitest';
import { game2026 } from '@/game/2026';
import type { MetricStats, TeamAggregate } from '@/game/types';
import { buildRows, dataColumns, fieldsOf, mergeDisplayEdits, strip, withEventTeams } from './rows';
import { compileFormula, validateFormula } from './formula';
import { fieldKey, getFieldValue } from './fields';
import { BLACKLIST_ORDER, PICKED_ORDER, type ComputedColumn, type PicklistRow } from './types';

/*
 * The picklist stores decisions; numbers are joined live from analytics for the chosen statistic.
 * (Tests may use the 2026 season directly; app code goes through gameForYear.)
 */
const game = game2026 as unknown as Parameters<typeof dataColumns>[0];
const pred = game.predictionMetric;
const stats = (mean: number, best: number): MetricStats => ({ n: 3, mean, sd: 1, min: 0, max: best, top80: mean, recent3: mean, best, series: [] });
const agg = (team: number, mean: number, best: number): TeamAggregate =>
    ({ team, n: 3, metrics: { [pred]: stats(mean, best) }, consistency: 0.8, lastMatchOrdinal: 3 } as unknown as TeamAggregate);
const analytics = {
    teams: [{ number: 1, nickname: 'One' }, { number: 2, nickname: 'Two' }, { number: 3, nickname: null }],
    aggregates: [agg(1, 10, 40), agg(2, 30, 31), agg(3, 20, 25)],
    external: {},
};
const predName = game.metrics.find(m => m.key === pred)!;
const predCol = predName.shortLabel ?? predName.label;
const cols = dataColumns(game);

describe('picklist rows', () => {
    it('a new list gets every team, best first by the prediction metric for the chosen statistic', () => {
        expect(withEventTeams([], analytics, game, 'mean').map(r => [r.teamNumber, r.picklistOrder])).toEqual([[2, 1], [3, 2], [1, 3]]);
        expect(withEventTeams([], analytics, game, 'max').map(r => r.teamNumber)).toEqual([1, 2, 3]);
    });

    it('teams added to the event later join at the bottom; the existing order is untouched', () => {
        const stored: PicklistRow[] = [{ teamNumber: 3, picklistOrder: 1 }, { teamNumber: 1, picklistOrder: 2 }];
        expect(withEventTeams(stored, analytics, game, 'mean')).toEqual([...stored, { teamNumber: 2, picklistOrder: 3 }]);
        const full = withEventTeams(stored, analytics, game, 'mean');
        expect(withEventTeams(full, analytics, game, 'mean')).toBe(full);
    });

    it('switching Average to Max changes the numbers, never the order', () => {
        const stored = withEventTeams([], analytics, game, 'mean');
        const avg = buildRows(stored, analytics, cols, [], 'mean');
        const max = buildRows(stored, analytics, cols, [], 'max');
        expect(avg.map(r => r.picklistOrder)).toEqual(max.map(r => r.picklistOrder));
        expect(getFieldValue(avg.find(r => r.teamNumber === 1)!, predCol)).toBe(10);
        expect(getFieldValue(max.find(r => r.teamNumber === 1)!, predCol)).toBe(40);
        expect(getFieldValue(avg[0], 'Matches')).toBe(3);
    });

    it('only decisions are saved: numbers, formula values and nicknames are stripped, notes kept', () => {
        const notes: ComputedColumn = { name: 'Notes', formula: '', type: 'text' };
        const score: ComputedColumn = { name: 'Score', formula: `2 * ${predCol}`, type: 'numeric' };
        const stored: PicklistRow[] = [{ teamNumber: 1, picklistOrder: 1, notes: 'fast' }, { teamNumber: 2, picklistOrder: PICKED_ORDER, _prevPicklistOrder: 2 }];
        const display = buildRows(stored, analytics, cols, [score, notes], 'mean');
        expect(getFieldValue(display[0], 'Score')).toBe(20);
        expect(strip(display, [score, notes])).toEqual(stored);
    });

    it('a team no longer at the event is hidden but keeps its place and notes', () => {
        const notes: ComputedColumn = { name: 'Notes', formula: '', type: 'text' };
        const stored: PicklistRow[] = [{ teamNumber: 1, picklistOrder: 1 }, { teamNumber: 99, picklistOrder: 2, notes: 'left' }];
        const display = buildRows(stored, analytics, cols, [notes], 'mean');
        expect(display.map(r => r.teamNumber)).toEqual([1]);
        const edited = mergeDisplayEdits(stored, display.map(r => ({ ...r, picklistOrder: 5 })), [notes]);
        expect(edited).toEqual([{ teamNumber: 1, picklistOrder: 5 }, { teamNumber: 99, picklistOrder: 2, notes: 'left' }]);
    });

    it('a blacklist rule moves matching teams to the blacklist and remembers their place', () => {
        const rule: ComputedColumn = { name: 'Too slow', formula: `${predCol} < 15`, type: 'boolean', isBlacklist: true };
        const stored = withEventTeams([], analytics, game, 'mean');
        const display = buildRows(stored, analytics, cols, [rule], 'mean');
        const t1 = strip(display, [rule]).find(r => r.teamNumber === 1)!;
        expect(t1).toEqual({ teamNumber: 1, picklistOrder: BLACKLIST_ORDER, _prevPicklistOrder: 3 });
    });

    it('formulas can use every data column by its display name', () => {
        const fields = fieldsOf(cols, []);
        expect(validateFormula(`0.5 * ${predCol} + EPA - Rank`, 'numeric', fields.slice(2))).toBeNull();
        expect(compileFormula(`${predCol} > 1`, fields.slice(2)).referenced).toEqual([predCol]);
        expect(fields.slice(0, 4)).toEqual(['Picklist Order', 'Team', 'Rank', 'Matches']);
        expect(fieldKey('Picklist Order')).toBe('picklistOrder');
    });
});
