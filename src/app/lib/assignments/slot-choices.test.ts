import { describe, expect, it } from 'vitest';
import { slotChoices } from './slot-choices';
import type { Match, Station } from '@/app/lib/types';

const m = (n: number, day = 13): Match => ({ id: n, eventId: 1, key: `q${n}`, compLevel: 'qm', setNumber: 1, matchNumber: n, ordinal: n, scheduledTime: new Date(Date.UTC(2026, 2, day, 9, n)).toISOString(), predictedTime: null, actualTime: null, redTeams: [1, 2, 3], blueTeams: [4, 5, 6], redScore: null, blueScore: null, winningAlliance: null, scoreBreakdown: null, videos: null, isStale: false });
const matches = [m(1), m(2), m(3), m(4)];
const scouts = ['Noa', 'Omer', 'Itai', 'Maya', 'Dor', 'Gal'].map((name, i) => ({ id: i + 1, name }));
const a = (matchId: number, station: Station, scouterId: number) => ({ matchId, station, scouterId });
// Match 2: Noa red1 (the slot we open), Omer red2. Itai scouts match 3. Maya is off; Dor not scouting; Gal is free.
const assignments = [a(2, 'red1', 1), a(2, 'red2', 2), a(3, 'blue1', 3), a(1, 'red3', 3)];

describe('slotChoices', () => {
    const choices = slotChoices({
        match: matches[1], station: 'red1', scouts, assignments, matches,
        dayOf: () => '2026-03-13', daysOff: { 4: ['2026-03-13'] }, excluded: new Set([5]),
    });
    const byName = (n: string) => choices.find(c => c.name === n)!;

    it('labels everyone and never lets a scouter take a second robot in the same match', () => {
        expect(byName('Noa').status).toBe('current');
        expect(byName('Omer')).toMatchObject({ status: 'in_match', selectable: false });
        expect(byName('Omer').label).toContain('R2');
        expect(byName('Maya')).toMatchObject({ status: 'off_today', selectable: false });
        expect(byName('Dor')).toMatchObject({ status: 'not_scouting', selectable: false });
        expect(byName('Itai')).toMatchObject({ status: 'nearby', selectable: true });
        expect(byName('Gal')).toMatchObject({ status: 'break', selectable: true });
    });

    it('puts the current scouter first, then people on a break (fewest matches first), then the rest', () => {
        expect(choices.map(c => c.name)).toEqual(['Noa', 'Gal', 'Itai', 'Omer', 'Maya', 'Dor']);
    });
});
