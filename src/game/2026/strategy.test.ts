import { describe, expect, it } from 'vitest';
import type { MetricStats, TeamAggregate } from '../types';
import { strategyHints } from './strategy';

const stat = (mean: number): MetricStats => ({ n: 6, mean, sd: 1, min: mean, max: mean, top80: mean, recent3: mean, best: mean, series: [] });
const agg = (team: number, m: Record<string, number>): TeamAggregate =>
    ({ team, n: 6, metrics: Object.fromEntries(Object.entries(m).map(([k, v]) => [k, stat(v)])), consistency: 0.8, lastMatchOrdinal: 6 }) as unknown as TeamAggregate;

const base = {
    ourTeam: 2630, ours: [2630, 1, 2], opponents: [10, 11, 12],
    aggs: {
        2630: agg(2630, { contributedPoints: 90, didDefense: 0, didDelivery: 0, totalFuelScored: 60 }),
        1: agg(1, { contributedPoints: 70, didDefense: 0.1, didDelivery: 0.2, totalFuelScored: 30 }),
        2: agg(2, { contributedPoints: 20, didDefense: 0.6, defenseRating: 4, didDelivery: 0.7, totalFuelScored: 5 }),
        10: agg(10, { contributedPoints: 40 }), 11: agg(11, { contributedPoints: 110 }), 12: agg(12, { contributedPoints: 30 }),
    },
    pits: {},
};
const texts = (ctx: Parameters<typeof strategyHints>[0]) => strategyHints(ctx).map(h => h.text);

describe('2026 strategy hints', () => {
    it('names the biggest threat and a low-scoring defender', () => {
        const t = texts(base);
        expect(t.some(x => x.startsWith('Biggest threat: 11'))).toBe(true);
        expect(t.some(x => x.startsWith('Defender: 2'))).toBe(true);
    });

    it('flags partners who want the same auto start or the same only climb position; ignores "any"', () => {
        const hints = strategyHints({ ...base, pits: {
            2630: { preferredStart: 'left', climbPositions: ['side'] },
            1: { preferredStart: 'left', climbPositions: ['side'] },
            2: { preferredStart: 'any', climbPositions: ['side', 'middle'] },
        } });
        expect(hints.filter(h => h.tone === 'warn').map(h => h.text)).toEqual([
            'Auto start conflict: 2630 and 1 both prefer left. Agree on starts in the queue.',
            'Climb conflict: 2630 and 1 can only climb in the side position.',
        ]);
    });

    it('suggests a feeder only when we fall short of the Energized fuel target', () => {
        expect(texts(base).some(x => x.startsWith('Energized needs') && x.includes('2 delivers'))).toBe(true);
        const fuelRich = { ...base, aggs: { ...base.aggs, 2630: agg(2630, { contributedPoints: 90, totalFuelScored: 120 }) } };
        expect(texts(fuelRich).some(x => x.startsWith('Energized needs'))).toBe(false);
    });

    it('stays quiet without data', () => {
        expect(strategyHints({ ourTeam: 2630, ours: [2630, 1, 2], opponents: [10, 11, 12], aggs: {}, pits: {} })).toEqual([]);
    });
});
