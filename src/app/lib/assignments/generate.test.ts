import { describe, expect, it } from 'vitest';
import { dayKey, fairAssign } from './generate';
import type { Match } from '@/app/lib/types';

const match = (n: number, minutes: number, day = 13): Match => ({ id: n, eventId: 1, key: `q${n}`, compLevel: 'qm', setNumber: 1, matchNumber: n, ordinal: n, scheduledTime: new Date(Date.UTC(2026, 2, day, 9, minutes)).toISOString(), predictedTime: null, actualTime: null, redTeams: [1, 2, 3], blueTeams: [4, 5, 6], redScore: null, blueScore: null, winningAlliance: null, scoreBreakdown: null, videos: null, isStale: false });
const ids = (n: number) => Array.from({ length: n }, (_, i) => i + 1);
const sixty = Array.from({ length: 60 }, (_, i) => match(i + 1, i * 8));

describe('fairAssign', () => {
    it('fills all six stations with distinct scouters, one station per block', () => {
        const r = fairAssign(sixty, { scouterIds: ids(12) });
        expect(r.assignments).toHaveLength(60 * 6);
        expect(r.openSlots).toBe(0);
        for (const m of sixty) expect(new Set(r.assignments.filter(a => a.matchId === m.id).map(a => a.scouterId)).size).toBe(6);
        const b1 = r.assignments.filter(a => a.block === 1);
        for (const id of new Set(b1.map(a => a.scouterId))) expect(new Set(b1.filter(a => a.scouterId === id).map(a => a.station)).size).toBe(1);
    });

    it('with 12 scouters everyone alternates: equal load, never two blocks in a row', () => {
        const r = fairAssign(sixty, { scouterIds: ids(12) });
        const slots = r.loads.map(l => l.slots);
        expect(Math.max(...slots) - Math.min(...slots)).toBe(0);
        expect(Math.max(...r.loads.map(l => l.longestRun))).toBe(1);
    });

    it('with 9 scouters load differs by at most one block and nobody works three in a row', () => {
        const r = fairAssign(sixty, { scouterIds: ids(9) });
        const slots = r.loads.map(l => l.slots);
        expect(Math.max(...slots) - Math.min(...slots)).toBeLessThanOrEqual(5);
        expect(Math.max(...r.loads.map(l => l.longestRun))).toBeLessThanOrEqual(2);
    });

    it('respects days off and starts a new block on a new day', () => {
        const two = [...Array.from({ length: 10 }, (_, i) => match(i + 1, i * 8, 13)), ...Array.from({ length: 10 }, (_, i) => match(i + 11, i * 8, 14))];
        const off = (id: number, m: Match) => !(id === 1 && dayKey(m.scheduledTime, 'UTC') === '2026-03-14');
        const r = fairAssign(two, { scouterIds: ids(8), availableOn: off, dayOf: m => dayKey(m.scheduledTime, 'UTC') });
        expect(r.assignments.some(a => a.scouterId === 1 && a.matchId > 10)).toBe(false);
        expect(r.assignments.some(a => a.scouterId === 1 && a.matchId <= 10)).toBe(true);
        expect(r.assignments.filter(a => a.matchId > 10)).toHaveLength(60);
    });

    it('keeps locked slots and skipped matches, and counts prior load', () => {
        const locked = new Map([['3:red1', 99]]);
        const r = fairAssign(sixty.slice(0, 10), { scouterIds: ids(8), locked, skipMatchIds: new Set([1, 2]), priorLoad: new Map([[1, 50]]) });
        expect(r.assignments.some(a => a.matchId <= 2)).toBe(false);
        expect(r.assignments.some(a => a.matchId === 3 && a.station === 'red1')).toBe(false);
        expect(r.assignments.filter(a => a.matchId === 3)).toHaveLength(5);
        // scouter 1 already did a lot: gets the least new work
        const l1 = r.loads.find(l => l.scouterId === 1)!.slots;
        expect(l1).toBeLessThanOrEqual(Math.min(...r.loads.filter(l => l.scouterId !== 1).map(l => l.slots)));
    });

    it('fewer than six scouters leaves stations open instead of double-booking', () => {
        const r = fairAssign(sixty.slice(0, 5), { scouterIds: ids(4) });
        expect(r.assignments).toHaveLength(5 * 4);
        expect(r.openSlots).toBe(5 * 2);
    });

    it('a long pause starts a new block', () => {
        const withLunch = Array.from({ length: 8 }, (_, i) => match(i + 1, i * 8 + (i >= 3 ? 90 : 0)));
        expect(fairAssign(withLunch, { scouterIds: ids(12) }).blocks).toBe(2);
    });
});
