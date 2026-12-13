import 'server-only';
import { getSupabase } from '@/app/lib/supabase-server';
import type { Assignment, Station } from '@/app/lib/types';
import { must, rowToAssignment } from './rows';

const COLS = 'id, event_id, match_id, station, scouter_id, block, locked, matches(key)';

export async function listAssignments(eventId: number, scouterId?: number): Promise<Assignment[]> {
    let q = getSupabase().from('scouting_assignments').select(COLS).eq('event_id', eventId);
    if (scouterId !== undefined) q = q.eq('scouter_id', scouterId);
    return (must(await q, 'assignments') ?? []).map(rowToAssignment);
}

export type AssignmentUpsert = { matchId: number; station: Station; scouterId: number; block?: number | null; locked?: boolean };

export async function upsertAssignments(eventId: number, rows: AssignmentUpsert[]): Promise<number> {
    if (rows.length === 0) return 0;
    const payload = rows.map(r => ({ event_id: eventId, match_id: r.matchId, station: r.station, scouter_id: r.scouterId, block: r.block ?? null, locked: r.locked ?? false, updated_at: new Date().toISOString() }));
    for (let i = 0; i < payload.length; i += 200) {
        must(await getSupabase().from('scouting_assignments').upsert(payload.slice(i, i + 200), { onConflict: 'match_id,station' }), 'upsert assignments');
    }
    return payload.length;
}

export async function deleteAssignments(eventId: number, matchIds?: number[]): Promise<void> {
    let q = getSupabase().from('scouting_assignments').delete().eq('event_id', eventId);
    if (matchIds) q = q.in('match_id', matchIds);
    must(await q, 'delete assignments');
}

export async function deleteAssignment(id: number): Promise<void> {
    must(await getSupabase().from('scouting_assignments').delete().eq('id', id), 'delete assignment');
}

export async function updateAssignment(id: number, scouterId: number): Promise<void> {
    must(await getSupabase().from('scouting_assignments').update({ scouter_id: scouterId, updated_at: new Date().toISOString() }).eq('id', id), 'update assignment');
}

/** Remove automatic (not locked) assignments for the given matches. */
export async function deleteAutoAssignments(eventId: number, matchIds: number[]): Promise<void> {
    for (let i = 0; i < matchIds.length; i += 200) {
        must(await getSupabase().from('scouting_assignments').delete().eq('event_id', eventId).eq('locked', false).in('match_id', matchIds.slice(i, i + 200)), 'delete auto assignments');
    }
}

export async function setAssignmentLocked(id: number, locked: boolean): Promise<void> {
    must(await getSupabase().from('scouting_assignments').update({ locked }).eq('id', id), 'lock assignment');
}
