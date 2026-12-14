import { describe, expect, it } from 'vitest';
import { aggregateEvent, dedupeReports } from './aggregate';
import { predictMatch, predictMatchExternal } from './prediction';
import { computeSpr } from './spr';
import { ema, normalCdf, percentile, sd, solveLinear } from './stats';
import { game2026 } from '@/game/2026';
import type { Match, MatchReport } from '@/app/lib/types';

const report = (team: number, matchKey: string, ordinal: number, points: number, scouterId = 1, over: Partial<MatchReport> = {}): MatchReport => ({
    id: crypto.randomUUID(), eventId: 1, matchKey, matchId: ordinal, teamNumber: team, alliance: 'red', station: 'red1', scouterId, scouterName: `s${scouterId}`,
    gameYear: 2026, formVersion: '2026.1', data: {}, derived: { contributedPoints: points, totalFuelScored: points, towerPoints: 0, didDefense: 0, defenseRating: 0 },
    status: 'submitted', flagReason: null, flags: [], source: 'device', version: 1, clientSubmittedAt: null, receivedAt: new Date(ordinal * 1000).toISOString(), updatedAt: '', ...over,
});

describe('stats', () => {
    it('sd, percentile, ema, normalCdf, solveLinear', () => {
        expect(sd([2, 4, 4, 4, 5, 5, 7, 9])).toBeCloseTo(2.138, 2);
        expect(percentile([1, 2, 3, 4, 5], 0.5)).toBe(3);
        expect(ema([10, 10, 10])).toBeCloseTo(10, 9);
        expect(ema([0, 100], 0.5)).toBeCloseTo(66.67, 1);
        expect(normalCdf(0)).toBeCloseTo(0.5, 6);
        expect(normalCdf(1.96)).toBeCloseTo(0.975, 3);
        expect(solveLinear([[2, 1], [1, 3]], [3, 5])).toEqual([0.8, 1.4].map(v => expect.closeTo(v, 6)));
        expect(solveLinear([[1, 1], [1, 1]], [1, 2])).toBeNull();
    });
});

describe('aggregate', () => {
    it('computes mean/sd/top80/recent3 per metric and dedupes slots', () => {
        const reports = [report(2630, 'q1', 1, 50), report(2630, 'q2', 2, 60), report(2630, 'q3', 3, 70), report(2630, 'q3', 3, 999, 2, { status: 'flagged' })];
        const deduped = dedupeReports(reports, k => Number(k.slice(1)), false);
        expect(deduped).toHaveLength(3);
        const aggs = aggregateEvent(deduped, game2026);
        const a = aggs.get(2630)!;
        expect(a.n).toBe(3);
        expect(a.metrics.contributedPoints.mean).toBe(60);
        expect(a.metrics.contributedPoints.max).toBe(70);
        expect(a.metrics.contributedPoints.recent3).toBe(60);
        expect(a.consistency).toBeGreaterThan(0.8);
        expect(a.metrics.defenseRating.n).toBe(0); // onlyWhen didDefense
    });

    it('includeFlagged keeps the submitted one when both exist', () => {
        const reports = [report(1, 'q1', 1, 10, 1, { status: 'flagged' }), report(1, 'q1', 1, 12, 2)];
        expect(dedupeReports(reports, () => 1, true)[0].derived.contributedPoints).toBe(12);
    });
});

describe('prediction', () => {
    it('symmetric alliances are a coin flip, stronger alliance is favoured', () => {
        const reports = [1, 2, 3, 4, 5, 6].flatMap(t => [report(t, 'q1', 1, t <= 3 ? 50 : 50), report(t, 'q2', 2, t <= 3 ? 52 : 52)]);
        const aggs = aggregateEvent(dedupeReports(reports, k => Number(k.slice(1)), false), game2026);
        expect(predictMatch(aggs, game2026, [1, 2, 3], [4, 5, 6]).pRed).toBeCloseTo(0.5, 5);
        const strong = [1, 2, 3, 4, 5, 6].flatMap(t => [report(t, 'q1', 1, t <= 3 ? 80 : 40), report(t, 'q2', 2, t <= 3 ? 85 : 45)]);
        const p = predictMatch(aggregateEvent(dedupeReports(strong, k => Number(k.slice(1)), false), game2026), game2026, [1, 2, 3], [4, 5, 6]);
        expect(p.pRed).toBeGreaterThan(0.99);
        expect(p.red.mean).toBeCloseTo(247.5);
        expect(p.rp.red.energized).toBeGreaterThan(0.99);
    });

    it('gives a team with no reports the event median instead of 0', () => {
        const reports = [1, 2, 3, 4, 5].flatMap(t => [report(t, 'q1', 1, 60), report(t, 'q2', 2, 62)]);
        const p = predictMatch(aggregateEvent(dedupeReports(reports, k => Number(k.slice(1)), false), game2026), game2026, [1, 2, 3], [4, 5, 99]);
        expect(p.missing).toEqual([99]);
        expect(p.blue.perTeam.find(x => x.team === 99)!.mean).toBeCloseTo(61);
        expect(p.pRed).toBeCloseTo(0.5, 5);
    });
});

describe('external prediction (EPA + xP)', () => {
    const ext = (epa?: number, xp?: number, xVar?: number) => ({
        ...(epa !== undefined ? { statbotics: { epa_total: epa, epa_sd: 20 } } : {}),
        ...(xp !== undefined ? { match13: { xp, ...(xVar !== undefined ? { xVar } : {}) } } : {}),
    });

    it('averages EPA and xP per robot and sums the alliance', () => {
        const p = predictMatchExternal({ 1: ext(100, 120, 400), 2: ext(80), 3: ext(undefined, 60), 4: ext(50, 50), 5: ext(50, 50), 6: ext(50, 50) }, game2026, [1, 2, 3], [4, 5, 6])!;
        expect(p.red.mean).toBeCloseTo(110 + 80 + 60);
        expect(p.blue.mean).toBeCloseTo(150);
        expect(p.red.perTeam[0].sd).toBeCloseTo(20); // sqrt(xVar)
        expect(p.sources).toEqual({ epa: 5, xp: 5 });
        expect(p.pRed).toBeGreaterThan(0.9);
    });

    it('lets a robot with neither rating borrow the median, and returns null with no ratings at all', () => {
        const p = predictMatchExternal({ 1: ext(90), 2: ext(90), 3: ext(90), 4: ext(90), 5: ext(90) }, game2026, [1, 2, 3], [4, 5, 6])!;
        expect(p.missing).toEqual([6]);
        expect(p.pRed).toBeCloseTo(0.5, 5);
        expect(predictMatchExternal({}, game2026, [1, 2, 3], [4, 5, 6])).toBeNull();
    });
});

describe('SPR', () => {
    it('attributes alliance error to the over-counting scouter', () => {
        const matches: Match[] = [];
        const reports: MatchReport[] = [];
        // 10 matches, crews of 3 drawn from 5 scouters; scouter 3 always over-counts by 5.
        for (let m = 1; m <= 10; m++) {
            const red = [100 + m, 200 + m, 300 + m];
            matches.push({ id: m, eventId: 1, key: `q${m}`, compLevel: 'qm', setNumber: 1, matchNumber: m, ordinal: m, scheduledTime: null, predictedTime: null, actualTime: null, redTeams: red, blueTeams: [1, 2, 3], redScore: 150, blueScore: 0, winningAlliance: 'red', scoreBreakdown: { red: { totalPoints: 150 + 4, foulPoints: 4 }, blue: { totalPoints: 0, foulPoints: 0 } }, videos: null, isStale: false });
            red.forEach((t, i) => {
                const scouter = ((i + m) % 5) + 1;
                reports.push(report(t, `q${m}`, m, 50 + (scouter === 3 ? 5 : 0), scouter));
            });
        }
        const r = computeSpr(matches, reports, game2026);
        expect(r.alliances.length).toBe(10);
        const worst = r.rows[r.rows.length - 1];
        expect(worst.scouterId).toBe(3);
        expect(worst.spr).toBeCloseTo(5, 0);
        expect(r.rows[0].spr).toBeLessThan(1);
    });
});
