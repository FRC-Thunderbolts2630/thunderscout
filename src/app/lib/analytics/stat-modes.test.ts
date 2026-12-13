import { describe, expect, it } from 'vitest';
import { parseStatMode, pickStat, statsFor } from './aggregate';

const vals = (xs: number[], ordinals?: number[]) => xs.map((value, i) => ({ matchKey: `q${ordinals?.[i] ?? i + 1}`, ordinal: ordinals?.[i] ?? i + 1, value }));

describe('stat modes', () => {
    it('Top 80% drops floor(20% of n) worst matches: none below 5, 1 of 5, 2 of 10', () => {
        expect(statsFor(vals([7])).top80).toBe(7);
        expect(statsFor(vals([10, 20, 30, 40])).top80).toBe(25);
        expect(statsFor(vals([0, 10, 20, 30, 40])).top80).toBe(25);
        expect(statsFor(vals([0, 0, 10, 10, 10, 10, 10, 10, 10, 10])).top80).toBe(10);
    });

    it('Recent 3 averages the last three by match order, or all when fewer', () => {
        expect(statsFor(vals([])).recent3).toBe(0);
        expect(statsFor(vals([10, 20])).recent3).toBe(15);
        expect(statsFor(vals([10, 20, 30])).recent3).toBe(20);
        // out of order input: ordinals 7..1, values 70..10 → last three by order are 50, 60, 70
        expect(statsFor(vals([70, 60, 50, 40, 30, 20, 10], [7, 6, 5, 4, 3, 2, 1])).recent3).toBe(60);
    });

    it('Max is the highest value, or the lowest for lower-is-better stats', () => {
        expect(pickStat(statsFor(vals([3, 9, 5])), 'max')).toBe(9);
        expect(pickStat(statsFor(vals([1, 0, 1, 1, 0]), true), 'max')).toBe(0);
    });

    it('Top 80% of a lower-is-better rate drops the matches with the issue', () => {
        // 1 issue in 5 matches: Average 20%, Top 80% 0%
        const s = statsFor(vals([0, 1, 0, 0, 0]), true);
        expect(s.mean).toBeCloseTo(0.2);
        expect(s.top80).toBe(0);
    });

    it('no matches → no value in any mode; retired modes fall back to Average', () => {
        const empty = statsFor([]);
        for (const m of ['mean', 'top80', 'recent3', 'max'] as const) expect(pickStat(empty, m)).toBeNull();
        expect(pickStat(undefined, 'mean')).toBeNull();
        expect(parseStatMode('capability')).toBe('mean');
        expect(parseStatMode('ema')).toBe('mean');
        expect(parseStatMode('top80')).toBe('top80');
    });
});
