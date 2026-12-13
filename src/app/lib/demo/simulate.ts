import 'server-only';
import { gameForYear } from '@/game';
import { readExternal } from '@/game/external-lookup';
import type { EventSummary, Match, Station } from '@/app/lib/types';
import { STATIONS, allianceOf, teamAtStation } from '@/app/lib/types';
import { listEventTeams, updateEvent } from '@/app/lib/db/events';
import { listMatches, setMatchResult, shiftMatchTimes } from '@/app/lib/db/matches';
import { listExternal } from '@/app/lib/db/external';
import { createScouter, findScouterByName, listScouters } from '@/app/lib/db/scouters';
import { insertMatchReports, upsertPitReports, deleteMatchReports, deletePitReports } from '@/app/lib/db/reports';
import { deleteAssignments, upsertAssignments, type AssignmentUpsert } from '@/app/lib/db/assignments';
import { generateAssignments } from '@/app/lib/assignments/generate';
import { mulberry32, hashSeed } from './rng';

const DEMO_SCOUTERS = ['demo-Noa', 'demo-Yuval', 'demo-Tamar', 'demo-Itai', 'demo-Maya', 'demo-Omer', 'demo-Shira', 'demo-Daniel'];
const OVERCOUNTER = 0; // demo-Noa always over-counts teleop fuel by ~25% so SPR has something to show

export type SimulateOptions = { revealShare?: number };

/**
 * Fill a demo event with plausible scouting data from the active game:
 * one report per robot per match from a pool of demo scouters, a few
 * deliberate errors (over-counting scouter, missing slot, duplicate slot),
 * simulated official scores consistent with the true answers, and a pit
 * report per team.
 */
export async function simulateEvent(event: EventSummary, opts: SimulateOptions = {}): Promise<{ reports: number; pits: number; matches: number }> {
    const game = gameForYear(event.year);
    const rng = mulberry32(hashSeed(event.key));
    const [teams, matches, external] = await Promise.all([listEventTeams(event.id), listMatches(event.id), listExternal(event.id)]);
    const playable = matches.filter(m => !m.isStale && m.redTeams.length === 3 && m.blueTeams.length === 3);

    // Team strength from EPA (or OPR, or rank), scaled to the active game's point range.
    const strengthRaw = new Map<number, number>();
    for (const t of teams) {
        const ext = external.get(t.number) ?? {};
        const epa = readExternal(ext, game.external.epaTotal ?? { source: 'statbotics', candidates: ['epa_total'] });
        const opr = readExternal(ext, { source: 'oprs', candidates: ['opr'] });
        const rank = readExternal(ext, { source: 'rankings', candidates: ['rank'] });
        strengthRaw.set(t.number, epa ?? opr ?? (rank !== undefined ? -rank : rng() * 10));
    }
    const sorted = [...strengthRaw.entries()].sort((a, b) => b[1] - a[1]).map(([n]) => n);
    const strength = new Map(sorted.map((n, i) => [n, sorted.length > 1 ? 1 - i / (sorted.length - 1) : 0.5]));
    const profile = (team: number) => {
        const s = strength.get(team) ?? 0.5;
        return { strength: s, expectedPoints: 15 + s * 85 };
    };

    // Demo scouter pool (archived from the login roster).
    const scouters: { id: number; name: string }[] = [];
    for (const name of DEMO_SCOUTERS) {
        const existing = await findScouterByName(name);
        scouters.push(existing ?? await createScouter(name, { active: false, present: false }));
    }

    // Real scouters who are marked present join the rotation for "future" matches only (no fake past reports),
    // so the demo shows them a real shift with breaks.
    const present = (await listScouters({ activeOnly: true })).filter(s => s.present && !s.name.startsWith('demo-') && !s.name.startsWith('__qa__'));
    const qualsAll = playable.filter(m => m.compLevel === 'qm');
    const nowOrdinal = qualsAll[Math.max(1, Math.floor((opts.revealShare ?? 0.6) * qualsAll.length)) - 1]?.ordinal ?? playable.length;
    const futurePool = [...scouters, ...present.map(s => ({ id: s.id, name: s.name }))];

    await deleteMatchReports(event.id, { source: 'simulated' });
    await deletePitReports(event.id, { source: 'simulated' });

    const reports: Parameters<typeof insertMatchReports>[0] = [];
    const assignments: AssignmentUpsert[] = [];
    let block = 0;
    for (const [mi, m] of playable.entries()) {
        if (mi % 5 === 0) block++;
        const official: Record<'red' | 'blue', { total: number; fouls: number }> = { red: { total: 0, fouls: 0 }, blue: { total: 0, fouls: 0 } };
        for (const [si, station] of STATIONS.entries()) {
            const team = teamAtStation(m, station as Station);
            if (!team) continue;
            const trueAnswers = game.simulate(profile(team), rng);
            const trueDerived = game.computeDerived(game.answersSchema.parse(trueAnswers));
            official[allianceOf(station as Station)].total += trueDerived[game.predictionMetric] ?? 0;

            const future = m.ordinal > nowOrdinal;
            const scouter = scouters[(si + block) % scouters.length];
            if (!future) assignments.push({ matchId: m.id, station: station as Station, scouterId: scouter.id, block });
            if (rng() < 0.03) continue; // missed slot (assigned, never scouted)
            const reported = scouters.indexOf(scouter) === OVERCOUNTER ? overcount(trueAnswers, rng) : trueAnswers;
            const derived = game.computeDerived(game.answersSchema.parse(reported));
            const ts = m.scheduledTime ? new Date(new Date(m.scheduledTime).getTime() + 4 * 60_000).toISOString() : new Date().toISOString();
            reports.push({
                id: crypto.randomUUID(), eventId: event.id, matchKey: m.key, matchId: m.id, teamNumber: team, alliance: allianceOf(station as Station), station,
                scouterId: scouter.id, scouterName: scouter.name, gameYear: game.year, formVersion: game.formVersion, data: reported, derived,
                status: 'submitted', source: 'simulated', clientSubmittedAt: ts,
            });
            if (rng() < 0.01) { // duplicate slot by another scouter
                const other = scouters[(si + block + 3) % scouters.length];
                reports[reports.length - 1].status = 'flagged';
                reports[reports.length - 1].flagReason = 'duplicate_slot';
                reports.push({ ...reports[reports.length - 1], id: crypto.randomUUID(), scouterId: other.id, scouterName: other.name, status: 'flagged', flagReason: 'duplicate_slot' });
            }
        }
        for (const a of ['red', 'blue'] as const) official[a].fouls = rng() < 0.4 ? Math.floor(rng() * 4) * 5 : 0;
        await setMatchResult(m.id, {
            redScore: Math.round(official.red.total + official.blue.fouls),
            blueScore: Math.round(official.blue.total + official.red.fouls),
            scoreBreakdown: {
                red: { totalPoints: Math.round(official.red.total + official.blue.fouls), foulPoints: official.blue.fouls, simulated: true },
                blue: { totalPoints: Math.round(official.blue.total + official.red.fouls), foulPoints: official.red.fouls, simulated: true },
            },
            actualTime: m.scheduledTime,
        });
    }
    const nReports = await insertMatchReports(reports);
    // Future matches: the real generator (blocks of 5, round robin, same station per scouter) over the demo pool plus present scouters.
    const futureGen = generateAssignments(playable, { scouterIds: futurePool.map(s => s.id), blockSize: 5, skipBreaks: true, keepStations: true, fromOrdinal: nowOrdinal + 1, includePlayoffs: true });
    await deleteAssignments(event.id);
    await upsertAssignments(event.id, [...assignments, ...futureGen.assignments]);

    // Pit reports: capability profile per team.
    const pits = teams.map((t, i) => {
        const pitScouter = scouters[i % scouters.length];
        const s = strength.get(t.number) ?? 0.5;
        const data = simulatePit(game.year, s, rng);
        return { id: crypto.randomUUID(), eventId: event.id, teamNumber: t.number, scouterId: pitScouter.id, scouterName: pitScouter.name, gameYear: game.year, formVersion: game.formVersion, data, source: 'simulated' as const, clientSubmittedAt: new Date().toISOString() };
    });
    const nPits = await upsertPitReports(pits);

    // Simulated clock: reveal about 60% of qualification matches so "upcoming" flows have something to show.
    const quals = playable.filter(m => m.compLevel === 'qm');
    const reveal = Math.max(1, Math.floor((opts.revealShare ?? 0.6) * quals.length));
    const nowMatch = quals[reveal - 1];
    await updateEvent(event.id, { demoNowOrdinal: nowMatch?.ordinal ?? playable.length });
    // Line the schedule up with the wall clock: the first "unplayed" match is about 12 minutes from now,
    // so the home screen, drive-team page and countdowns behave like a live event.
    const next = playable.find(m => m.ordinal === (nowMatch?.ordinal ?? 0) + 1) ?? nowMatch;
    if (next?.scheduledTime) await shiftMatchTimes(event.id, Date.now() + 12 * 60_000 - new Date(next.scheduledTime).getTime());

    return { reports: nReports, pits: nPits, matches: playable.length };
}

function overcount(a: Record<string, unknown>, rng: () => number): Record<string, unknown> {
    const out = { ...a };
    for (const k of Object.keys(out)) {
        const v = out[k];
        if (typeof v === 'number' && /fuel/i.test(k) && v > 0) out[k] = Math.round(v * (1.15 + rng() * 0.2));
    }
    return out;
}

/** Generic pit answers; only keys the active pit form knows are kept by the schema when displayed. */
function simulatePit(year: number, s: number, rng: () => number): Record<string, unknown> {
    const pick = <T,>(xs: T[]) => xs[Math.floor(rng() * xs.length)];
    const game = gameForYear(year);
    const raw: Record<string, unknown> = {
        driveTrain: pick(['swerve', 'swerve', 'swerve', 'tank', 'mecanum']),
        weightKg: Math.round(40 + rng() * 20),
        shooterType: s > 0.7 ? pick(['turret', 'turret', 'single']) : pick(['single', 'dumper', 'turret', 'none']),
        hopperSize: Math.min(5, Math.max(1, Math.round(1 + s * 4 + (rng() - 0.5)))),
        intake: pick(['ground', 'ground', 'both', 'outpost']),
        canBump: rng() < 0.4 + s * 0.5,
        canTrench: rng() < 0.5 + s * 0.4,
        preferredStart: pick(['left', 'center', 'right', 'any']),
        autoRoutines: pick(['2 fuel + climb', 'Fuel only', 'Mobility + 1 fuel', 'None yet', '3 fuel, no climb']),
        climbLevels: s > 0.6 ? ['l1', 'l2', 'l3'] : s > 0.3 ? ['l1', 'l2'] : rng() < 0.7 ? ['l1'] : [],
        climbPositions: pick([['side'], ['middle'], ['side', 'middle']]),
        autoClimbCapable: rng() < s * 0.6,
        defenseRating: Math.round(rng() * 5),
        deliveryRating: Math.round(rng() * 5),
        minorIssue: rng() < 0.15,
        majorIssue: rng() < 0.05,
        issueNotes: '',
        photos: [],
        notes: pick(['', 'Very consistent driver', 'New intake this week', 'Fast but tippy', '']),
    };
    const parsed = game.pitSchema.safeParse(raw);
    return parsed.success ? parsed.data : {};
}
