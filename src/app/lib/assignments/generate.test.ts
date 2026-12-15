import { describe, expect, it } from 'vitest';
import { dayKey, fairAssign } from './generate';
import type { Match } from '@/app/lib/types';

const match = (n: number, minutes: number, day = 13): Match => ({ id: n, eventId: 1, key: `q${n}`, compLevel: 'qm', setNumber: 1, matchNumber: n, ordinal: n, scheduledTime: new Date(Date.UTC(2026, 2, day, 9, minutes)).toISOString(), predictedTime: null, actualTime: null, redTeams: [1, 2, 3], blueTeams: [4, 5, 6], redScore: null, blueScore: null, winningAlliance: null, scoreBreakdown: null, videos: null, isStale: false });
const ids = (n: number) => Array.from({ length: n }, (_, i) => i + 1);
const sixty = Array.from({ length: 60 }, (_, i) => match(i + 1, i * 8));

describe('fairAssign', () => {
    it('fills all six stations with distinct scouters, one alliance side per block', () => {
        const r = fairAssign(sixty, { scouterIds: ids(12) });
        expect(r.assignments).toHaveLength(60 * 6);
        expect(r.openSlots).toBe(0);
        for (const m of sixty) expect(new Set(r.assignments.filter(a => a.matchId === m.id).map(a => a.scouterId)).size).toBe(6);
        for (const block of new Set(r.assignments.map(a => a.block))) {
            const bl = r.assignments.filter(a => a.block === block);
            for (const id of new Set(bl.map(a => a.scouterId))) expect(new Set(bl.filter(a => a.scouterId === id).map(a => a.station.slice(0, -1))).size).toBe(1);
        }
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

    describe('variety: each scouter sees many different robots', () => {
        // A realistic qualification schedule: 36 teams, 72 matches, each team plays 12 (seeded, reproducible).
        const rng = (seed: number) => () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
        const schedule = (n: number, teams: number, seed = 7) => {
            const r = rng(seed); const out: Match[] = [];
            const all = Array.from({ length: teams }, (_, i) => i < teams - 1 ? 1000 + i : 2630);
            for (let i = 0; i < n; i++) {
                const pool = [...all].sort(() => r() - 0.5).slice(0, 6);
                out.push({ ...match(i + 1, i * 8), redTeams: pool.slice(0, 3), blueTeams: pool.slice(3) });
            }
            return out;
        };
        const quals = schedule(72, 36);
        const pairs = (as: { scouterId: number; matchId: number; station: string }[], ms: Match[]) => {
            const byId = new Map(ms.map(m => [m.id, m]));
            const c = new Map<string, number>();
            for (const a of as) { const m = byId.get(a.matchId)!; const team = a.station.startsWith('red') ? m.redTeams[Number(a.station[a.station.length - 1]) - 1] : m.blueTeams[Number(a.station[a.station.length - 1]) - 1]; const k = `${a.scouterId}:${team}`; c.set(k, (c.get(k) ?? 0) + 1); }
            return c;
        };

        it('nobody scouts the same team much more often than needed', () => {
            for (const n of [6, 9, 12]) {
                const r = fairAssign(quals, { scouterIds: ids(n), ourTeam: 2630 });
                const counts = [...pairs(r.assignments, quals).values()];
                // each scouter has ~72*6/n slots over 36 teams: the unavoidable minimum is ceil(slots/36).
                // Rare outliers are allowed (greedy per match); with 6 scouters nobody rests, so a few more.
                const floor = Math.ceil(Math.max(...r.loads.map(l => l.slots)) / 36);
                expect(Math.max(...counts), `${n} scouters`).toBeLessThanOrEqual(floor + 2);
                expect(counts.filter(c => c > Math.max(2, floor + 1)).length / counts.length, `${n} scouters`).toBeLessThanOrEqual(n <= 6 ? 0.05 : 0.02);   // measured: about 1 in 90 pairs reaches 3 with 9-12 scouters
                const slots = Math.max(...r.loads.map(l => l.slots));
                expect(Math.min(...r.loads.map(l => l.distinctTeams)), `${n} scouters`).toBeGreaterThanOrEqual(Math.min(34, Math.floor(slots * 0.6)));
            }
        });

        it('spreads our team across scouters and never gives it to the same scouter twice in a row', () => {
            const r = fairAssign(quals, { scouterIds: ids(9), ourTeam: 2630 });
            const ours = r.assignments.filter(a => { const m = quals.find(x => x.id === a.matchId)!; const t = a.station.startsWith('red') ? m.redTeams : m.blueTeams; return t[Number(a.station.slice(-1)) - 1] === 2630; })
                .sort((x, y) => x.matchId - y.matchId);
            for (let i = 1; i < ours.length; i++) expect(ours[i].scouterId).not.toBe(ours[i - 1].scouterId);
            expect(new Set(ours.map(a => a.scouterId)).size).toBeGreaterThanOrEqual(Math.min(9, ours.length - 1));
        });

        it('counts teams already scouted before a rebuild', () => {
            const r = fairAssign(quals.slice(0, 5), { scouterIds: [1, 2, 3, 4, 5, 6], priorTeams: new Map([[1, [quals[0].redTeams[0], quals[0].redTeams[0]]]]) });
            const first = r.assignments.find(a => a.matchId === 1 && a.station === 'red1');
            expect(first?.scouterId).not.toBe(1);
        });
    });

    describe('equal share', () => {
        const rng = (seed: number) => () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
        const two = (() => {
            const r = rng(3); const all = Array.from({ length: 36 }, (_, i) => 1000 + i);
            return Array.from({ length: 69 }, (_, i) => { const p = [...all].sort(() => r() - 0.5).slice(0, 6); return { ...match(i + 1, (i % 37) * 9, i < 37 ? 13 : 14), redTeams: p.slice(0, 3), blueTeams: p.slice(3) }; });
        })();
        const dayOf = (m: Match) => dayKey(m.scheduledTime, 'UTC');

        it('scouters with the same days get the same number of matches, give or take one', () => {
            for (const n of [7, 9, 11, 14]) {
                for (const blockSize of [3, 5, 8]) {
                    const r = fairAssign(two, { scouterIds: ids(n), blockSize, dayOf });
                    const slots = r.loads.map(l => l.slots);
                    expect(Math.max(...slots) - Math.min(...slots), `${n} scouters, shifts of ${blockSize}`).toBeLessThanOrEqual(1);
                    expect(r.assignments).toHaveLength(two.length * 6);
                }
            }
        });

        it('a one-day scouter gets a share in proportion to their day; the others stay within one', () => {
            const off = (id: number, m: Match) => !(id === 1 && dayOf(m) === '2026-03-14');
            const r = fairAssign(two, { scouterIds: ids(9), dayOf, availableOn: off });
            const others = r.loads.filter(l => l.scouterId !== 1).map(l => l.slots);
            expect(Math.max(...others) - Math.min(...others)).toBeLessThanOrEqual(1);
            const one = r.loads.find(l => l.scouterId === 1)!.slots;
            const expected = (37 / 69) * (others.reduce((a, b) => a + b, 0) / others.length);
            expect(Math.abs(one - expected)).toBeLessThanOrEqual(2);
            expect(r.assignments.some(a => a.scouterId === 1 && a.matchId > 37)).toBe(false);
        });

        it('reports the average break between shifts', () => {
            const r = fairAssign(two, { scouterIds: ids(9), blockSize: 5, dayOf });
            const withBreaks = r.loads.filter(l => l.avgBreak !== null);
            expect(withBreaks.length).toBeGreaterThan(0);
            for (const l of withBreaks) expect(l.avgBreak!).toBeGreaterThan(0);
        });
    });
});
