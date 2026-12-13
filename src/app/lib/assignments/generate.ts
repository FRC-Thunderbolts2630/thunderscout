import type { Match, Station } from '@/app/lib/types';
import { STATIONS } from '@/app/lib/types';

/*
 * Fair automatic assignment. The schedule is cut into blocks (default 5 matches; a new block also
 * starts at a new day or after a pause longer than 30 minutes). Each block gets a crew of up to six
 * scouters who are available that day, chosen so that work and rest are shared equally:
 *   1. nobody works a third block in a row while someone rested is available,
 *   2. fewest slots so far first (equal load),
 *   3. then whoever has rested longest (equal breaks).
 * A crew member keeps one station for the whole block. Locked slots (set by hand) and skipped
 * matches (played or already scouted) are never touched.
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
};

export type GeneratedAssignment = { matchId: number; station: Station; scouterId: number; block: number };
export type ScouterLoad = { scouterId: number; slots: number; blocks: number; longestRun: number };
export type FairResult = { assignments: GeneratedAssignment[]; loads: ScouterLoad[]; blocks: number; openSlots: number };

const timeMs = (m: Match) => { const t = m.predictedTime ?? m.scheduledTime; return t ? new Date(t).getTime() : null; };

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
    const stationOf = new Map<number, number>();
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

        // One station per crew member for the block: keep last block's station when it is free.
        const seat = new Map<number, number>(); // station index -> scouter
        const waiting: number[] = [];
        for (const id of crew) { const pref = stationOf.get(id); if (pref !== undefined && !seat.has(pref)) seat.set(pref, id); else waiting.push(id); }
        for (let si = 0; si < 6 && waiting.length; si++) if (!seat.has(si)) seat.set(si, waiting.shift()!);
        for (const [si, id] of seat) stationOf.set(id, si);

        const worked = new Set<number>(pinned);
        for (const m of block) {
            const lockedHere = new Set<number>();
            STATIONS.forEach(s => { const id = locked.get(`${m.id}:${s}`); if (id !== undefined) lockedHere.add(id); });
            STATIONS.forEach((station, si) => {
                if (locked.has(`${m.id}:${station}`)) { const id = locked.get(`${m.id}:${station}`)!; load.set(id, (load.get(id) ?? 0) + 1); return; }
                const id = seat.get(si);
                if (id === undefined || lockedHere.has(id) || !available(id, m)) { openSlots++; return; }
                assignments.push({ matchId: m.id, station, scouterId: id, block: bi + 1 });
                load.set(id, (load.get(id) ?? 0) + 1);
                worked.add(id);
            });
        }
        for (const id of opts.scouterIds) {
            if (worked.has(id)) {
                const r = (lastBlock.get(id) === bi - 1 ? run.get(id) ?? 0 : 0) + 1;
                run.set(id, r); longest.set(id, Math.max(longest.get(id) ?? 0, r));
                blocksWorked.set(id, (blocksWorked.get(id) ?? 0) + 1); lastBlock.set(id, bi);
            } else run.set(id, 0);
        }
    });

    const loads = opts.scouterIds.map(id => ({ scouterId: id, slots: (load.get(id) ?? 0) - (opts.priorLoad?.get(id) ?? 0), blocks: blocksWorked.get(id) ?? 0, longestRun: longest.get(id) ?? 0 }));
    return { assignments, loads, blocks: blocks.length, openSlots };
}

/** Calendar day of an instant in a timezone, as YYYY-MM-DD. */
export function dayKey(iso: string | null | undefined, timeZone?: string | null): string | null {
    if (!iso) return null;
    try { return new Intl.DateTimeFormat('en-CA', { timeZone: timeZone ?? undefined, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(iso)); }
    catch { return new Date(iso).toISOString().slice(0, 10); }
}
