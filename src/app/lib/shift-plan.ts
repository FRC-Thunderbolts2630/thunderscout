import type { EventBundle, Match, Station } from '@/app/lib/types';
import { teamAtStation } from '@/app/lib/types';
import { isPlayed } from './schedule';

/*
 * A scouter's personal plan for the rest of the event: which matches they scout, and the breaks
 * in between. Pure (no React), so the Home screen, the admin "schedule" dialog and tests share it.
 */

export type ShiftSlot = { type: 'match'; match: Match; station: Station; team: number };
export type ShiftBreak = {
    type: 'break';
    /** Matches the scouter is free for (empty for a field pause between two of your own matches). */
    matches: Match[];
    /** When the break starts (first free match) and ends (next assigned match), ISO or null without times. */
    startsAt: string | null;
    endsAt: string | null;
    minutes: number | null;
    /** The break contains a field pause longer than 30 minutes (lunch, end of day). */
    long: boolean;
};
export type ShiftSegment = ShiftSlot | ShiftBreak;

export type ShiftStatus =
    | { kind: 'none' }                                                     // no assignments at all
    | { kind: 'done'; lastSlot: ShiftSlot | null }                         // assigned, but nothing left
    | { kind: 'now'; slot: ShiftSlot }                                     // the field is on my match
    | { kind: 'soon'; slot: ShiftSlot; matchesAway: number; minutesAway: number | null }
    | { kind: 'break'; slot: ShiftSlot; matchesAway: number; minutesAway: number | null; breakStartedAt: string | null; breakEndsAt: string | null };

export type ShiftPlan = {
    status: ShiftStatus;
    segments: ShiftSegment[];
    upcoming: number;
    doneOrMissed: number;
    current: Match | undefined;
};

const SOON_MATCHES = 2;
const LONG_GAP_MS = 30 * 60_000;
export const timeOf = (m: Match) => m.predictedTime ?? m.scheduledTime;
const ms = (iso: string | null | undefined) => (iso ? new Date(iso).getTime() : null);

export function shiftPlan(bundle: Pick<EventBundle, 'matches' | 'assignments'>, scouterId: number, now: number = Date.now()): ShiftPlan {
    const matches = [...bundle.matches].filter(m => !m.isStale).sort((a, b) => a.ordinal - b.ordinal);
    const mine = new Map<number, Station>();
    for (const a of bundle.assignments) if (a.scouterId === scouterId) mine.set(a.matchId, a.station);
    const current = matches.find(m => !isPlayed(m));
    const slotOf = (m: Match): ShiftSlot | null => {
        const st = mine.get(m.id); if (!st) return null;
        const team = teamAtStation(m, st); return team ? { type: 'match', match: m, station: st, team } : null;
    };

    const past = matches.filter(m => isPlayed(m) && mine.has(m.id));
    const lastSlot = past.length ? slotOf(past[past.length - 1]) : null;
    if (mine.size === 0) return { status: { kind: 'none' }, segments: [], upcoming: 0, doneOrMissed: 0, current };

    const startIdx = current ? matches.indexOf(current) : matches.length;
    const future = matches.slice(startIdx);
    const lastMineIdx = future.map(m => mine.has(m.id)).lastIndexOf(true);
    const segments: ShiftSegment[] = [];
    let free: Match[] = [];
    const flush = (next: Match | null) => {
        if (!free.length) return;
        const startsAt = timeOf(free[0]);
        const endsAt = next ? timeOf(next) : null;
        const s = ms(startsAt), e = ms(endsAt);
        let long = false;
        const seq = next ? [...free, next] : free;
        for (let i = 1; i < seq.length; i++) {
            const a = ms(timeOf(seq[i - 1])), b = ms(timeOf(seq[i]));
            if (a !== null && b !== null && b - a > LONG_GAP_MS) long = true;
        }
        segments.push({ type: 'break', matches: free, startsAt, endsAt, minutes: s !== null && e !== null ? Math.max(0, Math.round((e - s) / 60_000)) : null, long });
        free = [];
    };
    for (let i = 0; i <= lastMineIdx; i++) {
        const m = future[i];
        const slot = slotOf(m);
        if (slot) {
            flush(m);
            const prev = segments[segments.length - 1];
            if (prev?.type === 'match') {
                const a = ms(timeOf(prev.match)), b = ms(timeOf(m));
                if (a !== null && b !== null && b - a > LONG_GAP_MS) {
                    segments.push({ type: 'break', matches: [], startsAt: timeOf(prev.match), endsAt: timeOf(m), minutes: Math.round((b - a) / 60_000), long: true });
                }
            }
            segments.push(slot);
        } else free.push(m);
    }

    const slots = segments.filter((s): s is ShiftSlot => s.type === 'match');
    const next = slots[0];
    let status: ShiftStatus;
    if (!next) status = { kind: 'done', lastSlot };
    else {
        const matchesAway = current ? next.match.ordinal - current.ordinal : 0;
        const nt = ms(timeOf(next.match));
        const minutesAway = nt !== null ? Math.max(0, Math.round((nt - now) / 60_000)) : null;
        if (matchesAway <= 0) status = { kind: 'now', slot: next };
        else if (matchesAway <= SOON_MATCHES) status = { kind: 'soon', slot: next, matchesAway, minutesAway };
        else status = {
            kind: 'break', slot: next, matchesAway, minutesAway,
            breakStartedAt: lastSlot ? timeOf(lastSlot.match) : (current ? timeOf(current) : null),
            breakEndsAt: timeOf(next.match),
        };
    }
    // While you are up now or next, the free match(es) in front of you are not a break worth showing.
    if ((status.kind === 'now' || status.kind === 'soon') && segments[0]?.type === 'break') segments.shift();
    return { status, segments, upcoming: slots.length, doneOrMissed: past.length, current };
}
