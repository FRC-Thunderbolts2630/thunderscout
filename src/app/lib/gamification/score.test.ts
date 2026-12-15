import { describe, expect, it } from 'vitest';
import { accuracyFor, computeGame, levelFor, xpForReport, XP } from './score';

const m = (n: number, played = true) => ({ key: `q${n}`, ordinal: n, played });

describe('game scoring', () => {
    it('levels', () => {
        expect(levelFor(0)).toMatchObject({ level: 1, title: 'Rookie', xpForNext: 40 });
        expect(levelFor(45)).toMatchObject({ level: 2, title: 'Scout', xpIntoLevel: 5 });
        expect(levelFor(99999).xpForNext).toBeNull();
    });

    it('xp per report: base, note', () => {
        expect(XP).toMatchObject({ report: 5, pit: 5, accuracyMax: 5 });
        expect(xpForReport({})).toBe(XP.report);
        expect(xpForReport({ notes: 'fast cycles, good driver' })).toBe(XP.report + XP.note);
        expect(xpForReport({ notes: 'ok' })).toBe(XP.report);
    });

    it('streak bonus, missed matches, upcoming and ranks', () => {
        const matches = [1, 2, 3, 4, 5, 6].map(n => m(n, n <= 5));
        const assignments = [1, 2, 3, 4, 5, 6].map(n => ({ matchKey: `q${n}`, station: 'red1', scouterId: 1 }))
            .concat([1, 2].map(n => ({ matchKey: `q${n}`, station: 'blue1', scouterId: 2 })));
        const reports = [1, 2, 3, 5].map(n => ({ scouterId: 1, matchKey: `q${n}`, station: 'red1', status: 'submitted', data: {} }))
            .concat([{ scouterId: 2, matchKey: 'q1', station: 'blue1', status: 'void', data: {} }]);
        const [a, b] = computeGame({ scouters: [{ id: 1, name: 'Noa' }, { id: 2, name: 'Itai' }], matches, assignments, reports, pits: [{ scouterId: 2 }] });
        expect(a).toMatchObject({ name: 'Noa', reports: 4, assignedPlayed: 5, assignedDone: 4, missed: 1, bestStreak: 3, streak: 1, upcoming: 1, rank: 1 });
        // 4 × 5 + streak bonuses (q2: +1, q3: +2) = 23
        expect(a.xp).toBe(23);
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
    it('accuracy from SPR adds XP and breaks ties', () => {
        expect(accuracyFor({ spr: 0, alliances: 5 }, 30)).toBe(100);
        expect(accuracyFor({ spr: -2, alliances: 5 }, 30)).toBe(100);
        expect(accuracyFor({ spr: 15, alliances: 5 }, 30)).toBe(50);
        expect(accuracyFor({ spr: 90, alliances: 5 }, 30)).toBe(0);
        expect(accuracyFor({ spr: 0, alliances: XP.accuracyMinChecked - 1 }, 30)).toBeNull();
        expect(accuracyFor({ spr: 0, alliances: 5 }, undefined)).toBeNull();

        const matches = [1, 2].map(n => m(n));
        const reports = [1, 2].flatMap(id => [1, 2].map(n => ({ scouterId: id, matchKey: `q${n}`, station: `red${id}`, status: 'submitted', data: {} })));
        const scouters = [{ id: 1, name: 'A' }, { id: 2, name: 'B' }, { id: 3, name: 'C' }];
        const spr = [{ scouterId: 1, spr: 15, alliances: 10 }, { scouterId: 2, spr: 3, alliances: 10 }, { scouterId: 3, spr: 0, alliances: 2 }];
        const [first, second, third] = computeGame({ scouters, matches, assignments: [], reports, pits: [], spr, sprScale: 30 });
        // Same reports; B is more accurate, so B earns more XP and ranks first.
        expect(first).toMatchObject({ name: 'B', accuracy: 90, accuracyXp: 45, xp: 2 * XP.report + 45, rank: 1, checked: 10, spr: 3 });
        expect(second).toMatchObject({ name: 'A', accuracy: 50, accuracyXp: 25, xp: 2 * XP.report + 25, rank: 2 });
        expect(third).toMatchObject({ name: 'C', accuracy: null, accuracyXp: 0, xp: 0, checked: 2 });
    });
});
