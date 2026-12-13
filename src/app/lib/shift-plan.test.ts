import { describe, expect, it } from 'vitest';
import { shiftPlan } from './shift-plan';
import type { Assignment, Match } from './types';

const T0 = Date.UTC(2026, 11, 13, 9, 0);
const match = (n: number, minutes: number, played = false): Match => ({
    id: n, eventId: 1, key: `e_qm${n}`, compLevel: 'qm', setNumber: 1, matchNumber: n, ordinal: n,
    scheduledTime: new Date(T0 + minutes * 60_000).toISOString(), predictedTime: null, actualTime: null,
    redTeams: [100 + n, 200 + n, 300 + n], blueTeams: [400 + n, 500 + n, 600 + n],
    redScore: played ? 50 : null, blueScore: played ? 40 : null, winningAlliance: null, scoreBreakdown: null, videos: null, isStale: false,
});
const assign = (matchId: number, scouterId = 7): Assignment => ({ id: matchId, eventId: 1, matchId, matchKey: `e_qm${matchId}`, station: 'red2', scouterId, block: 1, locked: false });
// 12 matches every 8 minutes, a 60 minute lunch before match 9; matches 1-3 played.
const matches = Array.from({ length: 12 }, (_, i) => match(i + 1, i * 8 + (i >= 8 ? 60 : 0), i < 3));

describe('shiftPlan', () => {
    it('no assignments → none', () => {
        expect(shiftPlan({ matches, assignments: [] }, 7).status.kind).toBe('none');
    });

    it('my match is on the field now', () => {
        const p = shiftPlan({ matches, assignments: [assign(4)] }, 7, T0 + 24 * 60_000);
        expect(p.status.kind).toBe('now');
        expect(p.current?.key).toBe('e_qm4');
    });

    it('soon when within two matches, with the right team and minutes', () => {
        const p = shiftPlan({ matches, assignments: [assign(5)] }, 7, T0 + 24 * 60_000);
        expect(p.status).toMatchObject({ kind: 'soon', matchesAway: 1, minutesAway: 8 });
        if (p.status.kind === 'soon') expect(p.status.slot.team).toBe(205);
        expect(p.segments.map(s => s.type)).toEqual(['match']); // no one-match "break" right before you are up
    });

    it('break with countdown, and break segments between my matches flag the lunch', () => {
        const p = shiftPlan({ matches, assignments: [assign(2), assign(7), assign(10)] }, 7, T0 + 24 * 60_000);
        expect(p.status).toMatchObject({ kind: 'break', matchesAway: 3, minutesAway: 24 });
        expect(p.segments.map(s => s.type)).toEqual(['break', 'match', 'break', 'match']);
        const lunch = p.segments[2];
        expect(lunch.type === 'break' && lunch.matches.map(m => m.matchNumber)).toEqual([8, 9]);
        expect(lunch.type === 'break' && lunch.long).toBe(true);
        expect(lunch.type === 'break' && lunch.minutes).toBe(8 + 60 + 8);
        expect(p.upcoming).toBe(2);
        expect(p.doneOrMissed).toBe(1);
    });

    it('a field pause between two back-to-back assignments is a long break with no free matches', () => {
        const p = shiftPlan({ matches, assignments: [assign(8), assign(9)] }, 7, T0);
        expect(p.segments.map(s => s.type)).toEqual(['break', 'match', 'break', 'match']);
        const pause = p.segments[2];
        expect(pause.type === 'break' && pause.matches.length).toBe(0);
        expect(pause.type === 'break' && pause.long && pause.minutes).toBe(68);
    });

    it('done when every assigned match is played', () => {
        const p = shiftPlan({ matches, assignments: [assign(1), assign(3)] }, 7);
        expect(p.status.kind).toBe('done');
        if (p.status.kind === 'done') expect(p.status.lastSlot?.match.key).toBe('e_qm3');
    });

    it('works without match times', () => {
        const untimed = matches.map(m => ({ ...m, scheduledTime: null }));
        const p = shiftPlan({ matches: untimed, assignments: [assign(9)] }, 7);
        expect(p.status).toMatchObject({ kind: 'break', minutesAway: null });
    });
});
