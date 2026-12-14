import 'server-only';
import { getSupabase } from '@/app/lib/supabase-server';
import { must } from './rows';

/*
 * Every active scouter and super scouter scouts every event day by default. The lead can take a
 * scouter off an event (this table) or mark single days off (scouter_days_off).
 */

/** Scouters the lead took off this event. */
export async function listExcluded(eventId: number): Promise<Set<number>> {
    const rows = must(await getSupabase().from('event_excluded_scouts').select('scouter_id').eq('event_id', eventId), 'excluded scouts');
    return new Set((rows ?? []).map(r => r.scouter_id as number));
}

/** Put scouters on (scouting = true) or take them off (false) this event. */
export async function setScouting(eventId: number, scouterIds: number[], scouting: boolean): Promise<void> {
    if (!scouterIds.length) return;
    const sb = getSupabase();
    if (scouting) must(await sb.from('event_excluded_scouts').delete().eq('event_id', eventId).in('scouter_id', scouterIds), 'put on event');
    else must(await sb.from('event_excluded_scouts').upsert(scouterIds.map(id => ({ event_id: eventId, scouter_id: id })), { onConflict: 'event_id,scouter_id', ignoreDuplicates: true }), 'take off event');
}
