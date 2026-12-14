import 'server-only';
import type { EventSummary, Match } from '@/app/lib/types';
import { getEvent, updateEvent } from '@/app/lib/db/events';
import { listMatches } from '@/app/lib/db/matches';
import { listScouters } from '@/app/lib/db/scouters';
import { listAssignments, deleteAutoAssignments, upsertAssignments } from '@/app/lib/db/assignments';
import { listDaysOff } from '@/app/lib/db/availability';
import { listExcluded } from '@/app/lib/db/roster';
import { OUR_TEAM } from '@/app/lib/our-team';
import { teamAtStation } from '@/app/lib/types';
import { getSetting } from '@/app/lib/db/settings';
import { logSync } from '@/app/lib/db/sync-log';
import { getSupabase } from '@/app/lib/supabase-server';
import { applyDemoClock } from '@/app/lib/bundle';
import { isPlayed } from '@/app/lib/schedule';
import { scoutsMatches } from '@/app/lib/auth/permissions';
import { dayKey, fairAssign, type ScouterLoad } from './generate';

export type ScouterChange = { scouterId: number; name: string; before: number; after: number };
export type AutoAssignResult = {
    ran: boolean; reason?: string; assigned: number; matches: number; scouters: number; openSlots: number;
    loads: ScouterLoad[]; changes: ScouterChange[]; summary: string;
};

/** Days (event timezone) that have matches, in order. */
export const eventDays = (event: EventSummary, matches: Match[]) =>
    [...new Set(matches.map(m => dayKey(m.scheduledTime, event.timezone)).filter((d): d is string => !!d))].sort();

/** "Noa +2, Itai -1" (largest moves first, at most 6 names). */
export function describeChanges(changes: ScouterChange[]): string {
    const moved = changes.filter(c => c.after !== c.before).sort((a, b) => Math.abs(b.after - b.before) - Math.abs(a.after - a.before));
    if (!moved.length) return 'no change';
    const first = (n: string) => n.split(' ')[0];
    const txt = moved.slice(0, 6).map(c => `${first(c.name)} ${c.after > c.before ? '+' : ''}${c.after - c.before}`).join(', ');
    return moved.length > 6 ? `${txt} and ${moved.length - 6} more` : txt;
}

/**
 * Build assignments for every match that is not played, not scouted and not locked by hand.
 * Scouts = every active scouter and super scouter, unless the lead took them off this event, on the days they are not off.
 * Before the lead presses "Create assignments" nothing runs automatically (create/force does);
 * `dryRun` computes the result for the preview without writing anything.
 */
export async function autoAssign(eventId: number, why: string, opts: { force?: boolean; dryRun?: boolean; blockSize?: number } = {}): Promise<AutoAssignResult> {
    const none: AutoAssignResult = { ran: false, assigned: 0, matches: 0, scouters: 0, openSlots: 0, loads: [], changes: [], summary: '' };
    const startedAt = new Date().toISOString();
    const event = await getEvent(eventId);
    if (!event) return { ...none, reason: 'no event' };
    if (!opts.force && !opts.dryRun && !event.assignmentsCreatedAt && !event.isDemo) return { ...none, reason: 'assignments not created yet' };
    if (!opts.force && !opts.dryRun && !(await getSetting<boolean>('auto_assign', true))) return { ...none, reason: 'automatic assignment is off' };
    const [raw, scouters, existing, daysOff, excluded, savedBlock, reports] = await Promise.all([
        listMatches(eventId), listScouters(), listAssignments(eventId), listDaysOff(eventId), listExcluded(eventId), getSetting<number>('assign_block_size', 5),
        getSupabase().from('match_reports').select('match_id').eq('event_id', eventId).neq('status', 'void'),
    ]);
    const blockSize = opts.blockSize ?? savedBlock;
    const matches = applyDemoClock(event, raw.filter(m => !m.isStale));
    // In a demo, reports for matches the simulated clock has not reached yet do not count.
    const hidden = new Set(event.isDemo && event.demoNowOrdinal !== null ? matches.filter(m => m.ordinal > event.demoNowOrdinal!).map(m => m.id) : []);
    const scouted = new Set((reports.data ?? []).map(r => r.match_id).filter((id): id is number => !!id && !hidden.has(id)));
    const skip = new Set(matches.filter(m => isPlayed(m) || scouted.has(m.id)).map(m => m.id));

    // Who scouts: every active scouter / super scouter the lead did not take off this event (days off apply
    // per day below). The demo's simulated crew only covers matches the demo already simulated.
    const pool = scouters.filter(s => s.active && !excluded.has(s.id) && scoutsMatches(s.role));
    const byMatch = new Map(matches.map(m => [m.id, m]));
    const locked = new Map<string, number>(), priorLoad = new Map<number, number>(), priorTeams = new Map<number, number[]>();
    for (const a of existing) {
        if (skip.has(a.matchId)) {
            priorLoad.set(a.scouterId, (priorLoad.get(a.scouterId) ?? 0) + 1);
            const m = byMatch.get(a.matchId); const t = m ? teamAtStation(m, a.station) : undefined;
            if (t !== undefined) priorTeams.set(a.scouterId, [...(priorTeams.get(a.scouterId) ?? []), t]);
        } else if (a.locked) locked.set(`${a.matchId}:${a.station}`, a.scouterId);
    }
    const dayOf = (m: Match) => dayKey(m.scheduledTime, event.timezone);
    const result = fairAssign(matches, {
        scouterIds: pool.map(s => s.id), blockSize, locked, skipMatchIds: skip, priorLoad, priorTeams, dayOf, includePlayoffs: true, ourTeam: OUR_TEAM,
        availableOn: (id, m) => { const d = dayOf(m); return !d || !daysOff.get(id)?.has(d); },
    });
    const target = matches.filter(m => !skip.has(m.id)).map(m => m.id);

    // What changed, per scouter, in the matches being rebuilt (locked slots count on both sides).
    const targetSet = new Set(target);
    const before = new Map<number, number>(), after = new Map<number, number>();
    for (const a of existing) if (targetSet.has(a.matchId)) before.set(a.scouterId, (before.get(a.scouterId) ?? 0) + 1);
    for (const a of result.assignments) after.set(a.scouterId, (after.get(a.scouterId) ?? 0) + 1);
    for (const [k, id] of locked) if (targetSet.has(Number(k.split(':')[0]))) after.set(id, (after.get(id) ?? 0) + 1);
    const names = new Map(scouters.map(s => [s.id, s.name]));
    const changes = [...new Set([...before.keys(), ...after.keys()])].map(id => ({ scouterId: id, name: names.get(id) ?? `#${id}`, before: before.get(id) ?? 0, after: after.get(id) ?? 0 }));
    const summary = existing.some(a => targetSet.has(a.matchId)) ? describeChanges(changes) : `${result.assignments.length} slots for ${pool.length} scouters`;
    const out = { ran: true, assigned: result.assignments.length, matches: target.length, scouters: pool.length, openSlots: result.openSlots, loads: result.loads, changes, summary };
    if (opts.dryRun) return out;

    await deleteAutoAssignments(eventId, target);
    await upsertAssignments(eventId, result.assignments);
    // The note the lead sees ("10:42 · Omer not here today: Noa +2"); rebuilds that changed nothing stay silent.
    if (summary !== 'no change' || opts.force) await logSync({ kind: 'auto_assign', eventId, status: 'ok', rows: result.assignments.length, message: `${why}: ${summary}`, startedAt });
    return out;
}

/**
 * "Start over": back to "not created yet". Removes the automatic assignments of matches that are not
 * played or scouted (cells set by hand stay), so the lead can set the event up again (or rehearse it on a demo).
 */
export async function resetAssignments(eventId: number): Promise<{ removed: number }> {
    const event = await getEvent(eventId);
    if (!event) return { removed: 0 };
    const [raw, existing, reports] = await Promise.all([
        listMatches(eventId), listAssignments(eventId),
        getSupabase().from('match_reports').select('match_id').eq('event_id', eventId).neq('status', 'void'),
    ]);
    const matches = applyDemoClock(event, raw.filter(m => !m.isStale));
    const hidden = new Set(event.isDemo && event.demoNowOrdinal !== null ? matches.filter(m => m.ordinal > event.demoNowOrdinal!).map(m => m.id) : []);
    const scouted = new Set((reports.data ?? []).map(r => r.match_id).filter((id): id is number => !!id && !hidden.has(id)));
    const open = matches.filter(m => !isPlayed(m) && !scouted.has(m.id)).map(m => m.id);
    const openSet = new Set(open);
    const removed = existing.filter(a => openSet.has(a.matchId) && !a.locked).length;
    await deleteAutoAssignments(eventId, open);
    await updateEvent(eventId, { assignmentsCreatedAt: null });
    await logSync({ kind: 'auto_assign', eventId, status: 'ok', rows: 0, message: `started over: ${removed} automatic slots removed`, startedAt: new Date().toISOString() });
    return { removed };
}

/** Fire-and-forget wrapper for routes: a failed rebalance must never fail the user's action. */
export async function autoAssignActive(why: string): Promise<void> {
    try {
        const id = await getSetting<number | null>('active_event_id', null);
        if (id) await autoAssign(id, why);
    } catch (e) { console.error('auto-assign failed', e); }
}
