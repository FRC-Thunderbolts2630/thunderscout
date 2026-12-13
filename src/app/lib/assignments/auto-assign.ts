import 'server-only';
import type { EventSummary, Match } from '@/app/lib/types';
import { getEvent } from '@/app/lib/db/events';
import { listMatches } from '@/app/lib/db/matches';
import { listScouters } from '@/app/lib/db/scouters';
import { listAssignments, deleteAutoAssignments, upsertAssignments } from '@/app/lib/db/assignments';
import { listDaysOff } from '@/app/lib/db/availability';
import { getSetting } from '@/app/lib/db/settings';
import { logSync } from '@/app/lib/db/sync-log';
import { getSupabase } from '@/app/lib/supabase-server';
import { applyDemoClock } from '@/app/lib/bundle';
import { isPlayed } from '@/app/lib/schedule';
import { scoutsMatches } from '@/app/lib/auth/permissions';
import { dayKey, fairAssign, type ScouterLoad } from './generate';

export type AutoAssignResult = { ran: boolean; reason?: string; assigned: number; matches: number; scouters: number; openSlots: number; loads: ScouterLoad[] };

/** Days (event timezone) that have matches, in order. */
export const eventDays = (event: EventSummary, matches: Match[]) =>
    [...new Set(matches.map(m => dayKey(m.scheduledTime, event.timezone)).filter((d): d is string => !!d))].sort();

/**
 * Rebuild assignments for every match that is not played, not scouted and not locked by hand.
 * Called whenever the schedule, the roster, presence or availability changes, and by "Rebalance now".
 */
export async function autoAssign(eventId: number, why: string, opts: { force?: boolean } = {}): Promise<AutoAssignResult> {
    const none: AutoAssignResult = { ran: false, assigned: 0, matches: 0, scouters: 0, openSlots: 0, loads: [] };
    const startedAt = new Date().toISOString();
    const event = await getEvent(eventId);
    if (!event) return { ...none, reason: 'no event' };
    if (!opts.force && !(await getSetting<boolean>('auto_assign', true))) return { ...none, reason: 'automatic assignment is off' };
    const [raw, scouters, existing, daysOff, blockSize, reports] = await Promise.all([
        listMatches(eventId), listScouters(), listAssignments(eventId), listDaysOff(eventId), getSetting<number>('assign_block_size', 5),
        getSupabase().from('match_reports').select('match_id').eq('event_id', eventId).neq('status', 'void'),
    ]);
    const matches = applyDemoClock(event, raw.filter(m => !m.isStale));
    // In a demo, reports for matches the simulated clock has not reached yet do not count.
    const hidden = new Set(event.isDemo && event.demoNowOrdinal !== null ? matches.filter(m => m.ordinal > event.demoNowOrdinal!).map(m => m.id) : []);
    const scouted = new Set((reports.data ?? []).map(r => r.match_id).filter((id): id is number => !!id && !hidden.has(id)));
    const skip = new Set(matches.filter(m => isPlayed(m) || scouted.has(m.id)).map(m => m.id));

    // Who scouts: present scouters and super scouters; a demo event also keeps its simulated crew.
    const pool = scouters.filter(s => (s.active && s.present && scoutsMatches(s.role)) || (event.isDemo && s.name.startsWith('demo-')));
    const locked = new Map<string, number>(), priorLoad = new Map<number, number>();
    for (const a of existing) {
        if (skip.has(a.matchId)) priorLoad.set(a.scouterId, (priorLoad.get(a.scouterId) ?? 0) + 1);
        else if (a.locked) locked.set(`${a.matchId}:${a.station}`, a.scouterId);
    }
    const dayOf = (m: Match) => dayKey(m.scheduledTime, event.timezone);
    const result = fairAssign(matches, {
        scouterIds: pool.map(s => s.id), blockSize, locked, skipMatchIds: skip, priorLoad, dayOf, includePlayoffs: true,
        availableOn: (id, m) => { const d = dayOf(m); return !d || !daysOff.get(id)?.has(d); },
    });
    const target = matches.filter(m => !skip.has(m.id)).map(m => m.id);
    await deleteAutoAssignments(eventId, target);
    await upsertAssignments(eventId, result.assignments);
    await logSync({ kind: 'auto_assign', eventId, status: 'ok', rows: result.assignments.length, message: `${why}: ${pool.length} scouters, ${target.length} matches, ${result.openSlots} open slots`, startedAt });
    return { ran: true, assigned: result.assignments.length, matches: target.length, scouters: pool.length, openSlots: result.openSlots, loads: result.loads };
}

/** Fire-and-forget wrapper for routes: a failed rebalance must never fail the user's action. */
export async function autoAssignActive(why: string): Promise<void> {
    try {
        const id = await getSetting<number | null>('active_event_id', null);
        if (id) await autoAssign(id, why);
    } catch (e) { console.error('auto-assign failed', e); }
}
