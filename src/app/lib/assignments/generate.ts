import type { Match, Station } from '@/app/lib/types';
import { STATIONS } from '@/app/lib/types';

export type GenerateOptions = {
    scouterIds: number[];
    blockSize?: number;        // matches per rotation block (default 5)
    breakMinutes?: number;     // a gap longer than this ends the run unless skipBreaks (default 30)
    skipBreaks?: boolean;
    keepStations?: boolean;    // keep each scouter on the same station across blocks
    fromOrdinal?: number;      // first match ordinal to (re)assign
    scoutedCounts?: Map<number, number>; // matches already scouted per scouter (fewest first)
    includePlayoffs?: boolean;
    /** match ids that already have reports: never reassigned */
    lockedMatchIds?: Set<number>;
};

export type GeneratedAssignment = { matchId: number; station: Station; scouterId: number; block: number };

/**
 * Scoutradioz-style generator: walk the schedule in blocks of N matches; each
 * block takes the next 6 scouters round-robin (fewest-scouted first), one per
 * station. Stops at the first long break unless skipBreaks. Never touches
 * matches that already have reports.
 */
export function generateAssignments(matches: Match[], opts: GenerateOptions): { assignments: GeneratedAssignment[]; stoppedAtBreak: boolean; lastOrdinal: number | null } {
    const blockSize = Math.max(1, opts.blockSize ?? 5);
    const breakMs = (opts.breakMinutes ?? 30) * 60_000;
    const from = opts.fromOrdinal ?? 1;
    const schedule = matches
        .filter(m => !m.isStale && m.ordinal >= from && (opts.includePlayoffs || m.compLevel === 'qm') && !opts.lockedMatchIds?.has(m.id))
        .sort((a, b) => a.ordinal - b.ordinal);
    if (schedule.length === 0 || opts.scouterIds.length === 0) return { assignments: [], stoppedAtBreak: false, lastOrdinal: null };

    // Round-robin queue: fewest scouted first, stable by id.
    const queue = [...opts.scouterIds].sort((a, b) => (opts.scoutedCounts?.get(a) ?? 0) - (opts.scoutedCounts?.get(b) ?? 0) || a - b);
    let qi = 0;
    const takeN = (n: number) => { const out: number[] = []; for (let i = 0; i < n; i++) { out.push(queue[qi % queue.length]); qi++; } return out; };
    const stationOf = new Map<number, number>(); // scouter -> station index (keepStations)

    const assignments: GeneratedAssignment[] = [];
    let block = 0, crew: number[] = [], stoppedAtBreak = false, lastOrdinal: number | null = null;
    for (let i = 0; i < schedule.length; i++) {
        const m = schedule[i];
        if (i > 0 && !opts.skipBreaks) {
            const prev = schedule[i - 1];
            const pt = prev.scheduledTime ? new Date(prev.scheduledTime).getTime() : null;
            const ct = m.scheduledTime ? new Date(m.scheduledTime).getTime() : null;
            if (pt !== null && ct !== null && ct - pt > breakMs) { stoppedAtBreak = true; break; }
        }
        if (i % blockSize === 0) { block++; crew = takeN(Math.min(6, queue.length)); }
        const used = new Set<number>();
        STATIONS.forEach((station, si) => {
            let scouter: number | undefined;
            if (opts.keepStations) {
                scouter = crew.find(c => stationOf.get(c) === si && !used.has(c))
                    ?? crew.find(c => !stationOf.has(c) && !used.has(c))
                    ?? crew.find(c => !used.has(c));
                if (scouter !== undefined && !stationOf.has(scouter)) stationOf.set(scouter, si);
            } else scouter = crew[si];
            if (scouter === undefined) return; // fewer than six scouters: leave the station open rather than double-book
            used.add(scouter);
            assignments.push({ matchId: m.id, station, scouterId: scouter, block });
        });
        lastOrdinal = m.ordinal;
    }
    return { assignments, stoppedAtBreak, lastOrdinal };
}
