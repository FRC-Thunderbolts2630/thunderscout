import { describe, expect, it } from 'vitest';
import { computeGame, levelFor, xpForReport, XP } from './score';

const m = (n: number, played = true) => ({ key: `q${n}`, ordinal: n, played });

describe('game scoring', () => {
    it('levels', () => {
        expect(levelFor(0)).toMatchObject({ level: 1, title: 'Rookie', xpForNext: 40 });
        expect(levelFor(45)).toMatchObject({ level: 2, title: 'Scout', xpIntoLevel: 5 });
        expect(levelFor(99999).xpForNext).toBeNull();
    });

    it('xp per report: base, assigned slot, note', () => {
        expect(xpForReport({}, false)).toBe(XP.report);
        expect(xpForReport({ notes: 'fast cycles, good driver' }, true)).toBe(XP.report + XP.assignedSlot + XP.note);
        expect(xpForReport({ notes: 'ok' }, true)).toBe(XP.report + XP.assignedSlot);
    });

    it('streak bonus, missed matches, upcoming and ranks', () => {
        const matches = [1, 2, 3, 4, 5, 6].map(n => m(n, n <= 5));
        const assignments = [1, 2, 3, 4, 5, 6].map(n => ({ matchKey: `q${n}`, station: 'red1', scouterId: 1 }))
            .concat([1, 2].map(n => ({ matchKey: `q${n}`, station: 'blue1', scouterId: 2 })));
        const reports = [1, 2, 3, 5].map(n => ({ scouterId: 1, matchKey: `q${n}`, station: 'red1', status: 'submitted', data: {} }))
            .concat([{ scouterId: 2, matchKey: 'q1', station: 'blue1', status: 'void', data: {} }]);
        const [a, b] = computeGame({ scouters: [{ id: 1, name: 'Noa' }, { id: 2, name: 'Itai' }], matches, assignments, reports, pits: [{ scouterId: 2 }] });
        expect(a).toMatchObject({ name: 'Noa', reports: 4, assignedPlayed: 5, assignedDone: 4, missed: 1, bestStreak: 3, streak: 1, upcoming: 1, rank: 1 });
        // 4 × (10 + 5) + streak bonuses (q2: +1, q3: +2) = 63
        expect(a.xp).toBe(63);
        expect(a.badges).toContain('first');
        expect(b).toMatchObject({ name: 'Itai', reports: 0, missed: 2, pits: 1, xp: XP.pit, rank: 2 });
    });

    it('badges: reliable, streaks, sharp eye', () => {
        const matches = Array.from({ length: 10 }, (_, i) => m(i + 1));
        const assignments = matches.map(x => ({ matchKey: x.key, station: 'red1', scouterId: 1 }));
        const reports = matches.map(x => ({ scouterId: 1, matchKey: x.key, station: 'red1', status: 'submitted', data: {} }));
        const [s] = computeGame({ scouters: [{ id: 1, name: 'A' }], matches, assignments, reports, pits: [], spr: [{ scouterId: 1, spr: 1.2, alliances: 6 }] });
        expect(s.badges).toEqual(expect.arrayContaining(['first', 'ten', 'streak5', 'streak10', 'reliable', 'sharp']));
    });
});
