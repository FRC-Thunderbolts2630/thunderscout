import type { Match, Station } from '@/app/lib/types';
import { STATIONS, teamAtStation } from '@/app/lib/types';

/*
 * Fair automatic assignment. The schedule is cut into blocks (default 5 matches; a new block also
 * starts at a new day or after a pause longer than 30 minutes). Each block gets a crew of up to six
 * scouters who are available that day, chosen so that work and rest are shared equally:
 *   1. nobody works a third block in a row while someone rested is available,
 *   2. fewest slots so far first (equal load),
 *   3. then whoever has rested longest (equal breaks).
 * A crew member keeps one alliance side (red or blue: one side of the stands) for the whole block.
 * Within that side, every match seats the three scouters on the three robots so that each scouter
 * sees as many different robots as possible: the cost of a seat is how often that scouter has
 * already scouted that team (our own team counts double, so it rotates across scouters), plus a
 * little for the team they scouted in the previous match. Locked slots (set by hand) and skipped
 * matches (played or already scouted) are never touched, but count in the history.
 */

export type FairOptions = {
    scouterIds: number[];
    /** false when the scouter is not at the event that day. Default: always available. */
    availableOn?: (scouterId: number, match: Match) => boolean;
    blockSize?: number;
    breakMinutes?: number;
    /** `${matchId}:${station}` → scouter, kept as is. */
    locked?: Map<string, number>;
    /** Matches to leave alone entirely. */
    skipMatchIds?: Set<number>;
    /** Slots each scouter already has in skipped matches (so load stays fair across a rebalance). */
    priorLoad?: Map<number, number>;
    includePlayoffs?: boolean;
    /** Day key of a match (event timezone); a change of day starts a new block. */
    dayOf?: (match: Match) => string | null;
    /** Our team: repeats on it cost double, so it is spread across scouters. */
    ourTeam?: number;
    /** Teams each scouter already scouted (skipped matches), so variety holds across a rebuild. */
    priorTeams?: Map<number, number[]>;
};

export type GeneratedAssignment = { matchId: number; station: Station; scouterId: number; block: number };
export type ScouterLoad = {
    scouterId: number; slots: number; blocks: number; longestRun: number; distinctTeams: number; maxSameTeam: number;
    /** Breaks between this scouter's shifts (same day) and their average length in matches. */
    breaks: number; avgBreak: number | null;
};
export type FairResult = { assignments: GeneratedAssignment[]; loads: ScouterLoad[]; blocks: number; openSlots: number };

const timeMs = (m: Match) => { const t = m.predictedTime ?? m.scheduledTime; return t ? new Date(t).getTime() : null; };

/** Cheapest way to seat `people` on `seats` (at most 3 each, so brute force is exact). Fills min(people, seats) seats. */
function bestSeating(people: number[], seats: Station[], cost: (id: number, s: Station) => number): Map<Station, number> {
    let best: Map<Station, number> = new Map(), bestCost = Infinity;
    const fill = Math.min(people.length, seats.length);
    const go = (si: number, used: Set<number>, cur: Map<Station, number>, c: number, placed: number) => {
        if (c >= bestCost) return;
        if (si === seats.length) { if (placed === fill) { bestCost = c; best = new Map(cur); } return; }
        // leave this seat empty only when there are more seats than people
        if (seats.length - si > fill - placed) go(si + 1, used, cur, c, placed);
        for (const id of people) {
            if (used.has(id)) continue;
            used.add(id); cur.set(seats[si], id);
            go(si + 1, used, cur, c + cost(id, seats[si]), placed + 1);
            used.delete(id); cur.delete(seats[si]);
        }
    };
    go(0, new Set(), new Map(), 0, 0);
    return best;
}

export function fairAssign(matches: Match[], opts: FairOptions): FairResult {
    const blockSize = Math.max(1, opts.blockSize ?? 5);
    const breakMs = (opts.breakMinutes ?? 30) * 60_000;
    const available = opts.availableOn ?? (() => true);
    const locked = opts.locked ?? new Map<string, number>();
    const schedule = matches
        .filter(m => !m.isStale && (opts.includePlayoffs || m.compLevel === 'qm') && !opts.skipMatchIds?.has(m.id))
        .sort((a, b) => a.ordinal - b.ordinal);

    // ---- blocks
    const blocks: Match[][] = [];
    for (const m of schedule) {
        const cur = blocks[blocks.length - 1];
        const prev = cur?.[cur.length - 1];
        const a = prev ? timeMs(prev) : null, b = timeMs(m);
        const pause = a !== null && b !== null && b - a > breakMs;
        const newDay = prev && opts.dayOf ? opts.dayOf(prev) !== opts.dayOf(m) : false;
        const gapInSchedule = prev ? m.ordinal - prev.ordinal > 1 : false; // skipped matches in between
        if (!cur || cur.length >= blockSize || pause || newDay || gapInSchedule) blocks.push([m]); else cur.push(m);
    }

    const load = new Map<number, number>(opts.scouterIds.map(id => [id, opts.priorLoad?.get(id) ?? 0]));
    const blocksWorked = new Map<number, number>(), run = new Map<number, number>(), longest = new Map<number, number>(), lastBlock = new Map<number, number>();
    const sideOf = new Map<number, 'red' | 'blue'>();
    const lastTeam = new Map<number, number | undefined>(), lastStation = new Map<number, Station>();
    const seen = new Map<number, Map<number, number>>();
    const see = (id: number, team: number | undefined) => {
        if (team === undefined) return;
        const m = seen.get(id) ?? new Map<number, number>(); m.set(team, (m.get(team) ?? 0) + 1); seen.set(id, m);
    };
    for (const [id, teams] of opts.priorTeams ?? []) for (const t of teams) see(id, t);
    const assignments: GeneratedAssignment[] = [];
    let openSlots = 0;

    blocks.forEach((block, bi) => {
        const pool = opts.scouterIds.filter(id => available(id, block[0]));
        // Scouters pinned by a locked slot anywhere in this block work it regardless.
        const pinned = new Set<number>();
        for (const m of block) for (const s of STATIONS) { const id = locked.get(`${m.id}:${s}`); if (id !== undefined) pinned.add(id); }
        const order = [...pool].filter(id => !pinned.has(id)).sort((x, y) =>
            (Number((run.get(x) ?? 0) >= 2) - Number((run.get(y) ?? 0) >= 2))
            || ((load.get(x) ?? 0) - (load.get(y) ?? 0))
            || ((lastBlock.get(x) ?? -1) - (lastBlock.get(y) ?? -1))
            || (x - y));
        const crew = order.slice(0, 6);

        // Seat cost: repeats of a team cost a lot (our team double), the team they scouted in the
        // previous match a bit more (our team much more), changing station a tiny bit.
        const seatCost = (id: number, m: Match, s: Station, seenMap: Map<number, Map<number, number>>, last: Map<number, number | undefined>) => {
            const team = teamAtStation(m, s);
            if (team === undefined) return 0;
            const ours = team === opts.ourTeam;
            const times = seenMap.get(id)?.get(team) ?? 0;
            return times * (ours ? 20 : 10) + (last.get(id) === team ? (ours ? 60 : 8) : 0) + (lastStation.get(id) === s ? 0 : 0.1);
        };
        // Seat one block for a given red/blue split; returns the seats and the total cost (pure, works on copies).
        const seatBlock = (side: Map<number, 'red' | 'blue'>, commit: boolean) => {
            const seenMap = commit ? seen : new Map([...seen].map(([k, v]) => [k, new Map(v)]));
            const last = commit ? lastTeam : new Map(lastTeam);
            const bump = (id: number, team: number | undefined) => { if (team === undefined) return; const mm = seenMap.get(id) ?? new Map<number, number>(); mm.set(team, (mm.get(team) ?? 0) + 1); seenMap.set(id, mm); };
            let total = 0;
            const out: GeneratedAssignment[] = [];
            for (const m of block) {
                const lockedHere = new Map<Station, number>();
                STATIONS.forEach(st => { const id = locked.get(`${m.id}:${st}`); if (id !== undefined) lockedHere.set(st, id); });
                for (const [st, id] of lockedHere) { bump(id, teamAtStation(m, st)); last.set(id, teamAtStation(m, st)); }
                const busy = new Set(lockedHere.values());
                for (const color of ['red', 'blue'] as const) {
                    const seats = STATIONS.filter(st => st.startsWith(color) && !lockedHere.has(st));
                    const people = crew.filter(id => side.get(id) === color && !busy.has(id) && available(id, m));
                    const seating = bestSeating(people, seats, (id, st) => seatCost(id, m, st, seenMap, last));
                    for (const st of seats) {
                        const id = seating.get(st);
                        if (id === undefined) continue;
                        total += seatCost(id, m, st, seenMap, last);
                        out.push({ matchId: m.id, station: st, scouterId: id, block: bi + 1 });
                        bump(id, teamAtStation(m, st)); last.set(id, teamAtStation(m, st));
                        if (commit) lastStation.set(id, st);
                    }
                }
            }
            return { out, total };
        };

        // Which crew members sit on the red side for this block: try every split (at most 20) and keep the
        // one with the fewest repeats; staying on last block's side is a small bonus (no walking around).
        const splits: Map<number, 'red' | 'blue'>[] = [];
        const redCount = Math.min(3, Math.ceil(crew.length / 2));
        const choose = (start: number, picked: number[]) => {
            if (picked.length === redCount) { splits.push(new Map(crew.map(id => [id, picked.includes(id) ? 'red' : 'blue'] as const))); return; }
            for (let i = start; i < crew.length; i++) choose(i + 1, [...picked, crew[i]]);
        };
        if (crew.length > 0) choose(0, []); else splits.push(new Map());
        let bestSide = splits[0], bestTotal = Infinity;
        for (const sp of splits) {
            if ([...sp.values()].filter(v => v === 'blue').length > 3) continue;
            const moves = crew.filter(id => sideOf.has(id) && sideOf.get(id) !== sp.get(id)).length;
            const t = seatBlock(sp, false).total + moves * 3;
            if (t < bestTotal) { bestTotal = t; bestSide = sp; }
        }
        for (const [id, sd] of bestSide) sideOf.set(id, sd);
        const { out } = seatBlock(bestSide, true);

        const worked = new Set<number>(pinned);
        for (const m of block) STATIONS.forEach(st => { const id = locked.get(`${m.id}:${st}`); if (id !== undefined) load.set(id, (load.get(id) ?? 0) + 1); });
        for (const a of out) { assignments.push(a); load.set(a.scouterId, (load.get(a.scouterId) ?? 0) + 1); worked.add(a.scouterId); }
        const seated = new Set(out.map(a => `${a.matchId}:${a.station}`));
        for (const m of block) for (const st of STATIONS) if (!locked.has(`${m.id}:${st}`) && !seated.has(`${m.id}:${st}`)) openSlots++;
        for (const id of opts.scouterIds) {
            if (worked.has(id)) {
                const r = (lastBlock.get(id) === bi - 1 ? run.get(id) ?? 0 : 0) + 1;
                run.set(id, r); longest.set(id, Math.max(longest.get(id) ?? 0, r));
                blocksWorked.set(id, (blocksWorked.get(id) ?? 0) + 1); lastBlock.set(id, bi);
            } else run.set(id, 0);
        }
    });

    // ---- equal share: shifts come in whole blocks, so loads can differ by a block or more. Move single
    // matches from the busiest scouter (relative to the matches they can attend) to the least busy one,
    // preferring a match right next to the receiver's own shift (their break shrinks a little instead of
    // being cut in two) and at the edge of the giver's shift, until nobody can get closer.
    const posOf = new Map(schedule.map((m, i) => [m.id, i]));
    const matchById = new Map(schedule.map(m => [m.id, m]));
    const inMatch = new Map<number, Set<number>>();
    for (const m of schedule) inMatch.set(m.id, new Set(STATIONS.map(st => locked.get(`${m.id}:${st}`)).filter((x): x is number => x !== undefined)));
    for (const a of assignments) inMatch.get(a.matchId)?.add(a.scouterId);
    const eligible = matches.filter(m => !m.isStale && (opts.includePlayoffs || m.compLevel === 'qm'));
    const capacity = new Map(opts.scouterIds.map(id => [id, eligible.filter(m => available(id, m)).length]));
    const share = (id: number, extra = 0) => ((load.get(id) ?? 0) + extra) / Math.max(1, capacity.get(id) ?? 0);
    const worksAt = (id: number, pos: number) => pos >= 0 && pos < schedule.length && !!inMatch.get(schedule[pos].id)?.has(id);
    for (let iter = 0; iter < 5000; iter++) {
        const pool = opts.scouterIds.filter(id => (capacity.get(id) ?? 0) > 0);
        if (pool.length < 2) break;
        const byShare = [...pool].sort((x, y) => share(y) - share(x));
        let moved = false;
        for (const heavy of byShare) {
            for (const light of [...byShare].reverse()) {
                if (light === heavy) continue;
                if (share(heavy, -1) < share(light, 1) - 1e-9) break;   // moving would just swap who is busier
                let best: GeneratedAssignment | null = null, bestScore = Infinity;
                for (const a of assignments) {
                    if (a.scouterId !== heavy) continue;
                    const m = matchById.get(a.matchId)!;
                    if (!available(light, m) || inMatch.get(m.id)!.has(light)) continue;
                    const pos = posOf.get(m.id)!;
                    const team = teamAtStation(m, a.station);
                    const score = (worksAt(light, pos - 1) || worksAt(light, pos + 1) ? 0 : 10)
                        - (!worksAt(heavy, pos - 1) || !worksAt(heavy, pos + 1) ? 3 : 0)
                        + (team !== undefined ? (seen.get(light)?.get(team) ?? 0) * 8 : 0);
                    if (score < bestScore) { bestScore = score; best = a; }
                }
                if (!best) continue;
                const m = matchById.get(best.matchId)!;
                const team = teamAtStation(m, best.station);
                inMatch.get(m.id)!.delete(heavy); inMatch.get(m.id)!.add(light);
                load.set(heavy, (load.get(heavy) ?? 0) - 1); load.set(light, (load.get(light) ?? 0) + 1);
                if (team !== undefined) { const h = seen.get(heavy); if (h) h.set(team, Math.max(0, (h.get(team) ?? 1) - 1)); see(light, team); }
                best.scouterId = light;
                moved = true; break;
            }
            if (moved) break;
        }
        if (!moved) break;
    }

    // ---- breaks: matches between two of a scouter's shifts on the same day
    const breakStats = new Map<number, number[]>();
    for (const id of opts.scouterIds) {
        const positions = schedule.map((m, i) => (inMatch.get(m.id)!.has(id) ? i : -1)).filter(i => i >= 0);
        const gaps: number[] = [];
        for (let k = 1; k < positions.length; k++) {
            const a = schedule[positions[k - 1]], b = schedule[positions[k]];
            const gap = positions[k] - positions[k - 1] - 1;
            if (gap > 0 && (!opts.dayOf || opts.dayOf(a) === opts.dayOf(b))) gaps.push(gap);
        }
        breakStats.set(id, gaps);
    }

    const loads = opts.scouterIds.map(id => {
        const teams = [...(seen.get(id)?.values() ?? [])].filter(n => n > 0);
        const gaps = breakStats.get(id) ?? [];
        return {
            scouterId: id, slots: (load.get(id) ?? 0) - (opts.priorLoad?.get(id) ?? 0), blocks: blocksWorked.get(id) ?? 0, longestRun: longest.get(id) ?? 0,
            distinctTeams: teams.length, maxSameTeam: teams.length ? Math.max(...teams) : 0,
            breaks: gaps.length, avgBreak: gaps.length ? gaps.reduce((x, y) => x + y, 0) / gaps.length : null,
        };
    });
    return { assignments, loads, blocks: blocks.length, openSlots };
}

/** Calendar day of an instant in a timezone, as YYYY-MM-DD. */
export function dayKey(iso: string | null | undefined, timeZone?: string | null): string | null {
    if (!iso) return null;
    try { return new Intl.DateTimeFormat('en-CA', { timeZone: timeZone ?? undefined, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(iso)); }
    catch { return new Date(iso).toISOString().slice(0, 10); }
}
