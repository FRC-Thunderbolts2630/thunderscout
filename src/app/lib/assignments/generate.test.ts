import { describe, expect, it } from 'vitest';
import { generateAssignments } from './generate';
import type { Match } from '@/app/lib/types';

const match = (n: number, minutes: number): Match => ({ id: n, eventId: 1, key: `q${n}`, compLevel: 'qm', setNumber: 1, matchNumber: n, ordinal: n, scheduledTime: new Date(Date.UTC(2026, 2, 13, 9, minutes)).toISOString(), predictedTime: null, actualTime: null, redTeams: [1, 2, 3], blueTeams: [4, 5, 6], redScore: null, blueScore: null, winningAlliance: null, scoreBreakdown: null, videos: null, isStale: false });

describe('generateAssignments', () => {
    const schedule = Array.from({ length: 12 }, (_, i) => match(i + 1, i * 8 + (i >= 8 ? 60 : 0))); // break before match 9

    it('fills six stations per match, rotates crews per block, stops at a break', () => {
        const ids = [1, 2, 3, 4, 5, 6, 7, 8];
        const r = generateAssignments(schedule, { scouterIds: ids, blockSize: 4 });
        expect(r.stoppedAtBreak).toBe(true);
        expect(r.lastOrdinal).toBe(8);
        expect(r.assignments).toHaveLength(8 * 6);
        const block1 = new Set(r.assignments.filter(a => a.block === 1).map(a => a.scouterId));
        const block2 = new Set(r.assignments.filter(a => a.block === 2).map(a => a.scouterId));
        expect(block1.size).toBe(6); expect(block2.size).toBe(6);
        expect(block1).not.toEqual(block2);
        // fairness: nobody gets more than 2 blocks' worth
        const perScouter = new Map<number, number>();
        for (const a of r.assignments) perScouter.set(a.scouterId, (perScouter.get(a.scouterId) ?? 0) + 1);
        expect(Math.max(...perScouter.values()) - Math.min(...perScouter.values())).toBeLessThanOrEqual(4);
    });

    it('skipBreaks continues past the gap and keepStations pins scouters', () => {
        const r = generateAssignments(schedule, { scouterIds: [1, 2, 3, 4, 5, 6], blockSize: 3, skipBreaks: true, keepStations: true });
        expect(r.assignments).toHaveLength(12 * 6);
        const stationsOf1 = new Set(r.assignments.filter(a => a.scouterId === 1).map(a => a.station));
        expect(stationsOf1.size).toBe(1);
    });

    it('never touches locked matches and starts from the given ordinal', () => {
        const r = generateAssignments(schedule, { scouterIds: [1, 2, 3, 4, 5, 6], fromOrdinal: 3, lockedMatchIds: new Set([4]), skipBreaks: true });
        expect(r.assignments.some(a => a.matchId < 3)).toBe(false);
        expect(r.assignments.some(a => a.matchId === 4)).toBe(false);
    });

    it('with fewer than six scouters leaves stations unassigned instead of double-booking', () => {
        const r = generateAssignments(schedule.slice(0, 2), { scouterIds: [1, 2, 3, 4] });
        expect(r.assignments).toHaveLength(2 * 4);
    });
});
