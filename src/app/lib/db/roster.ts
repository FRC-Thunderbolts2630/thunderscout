import 'server-only';
import { getSupabase } from '@/app/lib/supabase-server';
import { must } from './rows';

/** Scouters the lead picked for this event. */
export async function listRoster(eventId: number): Promise<Set<number>> {
    const rows = must(await getSupabase().from('event_roster').select('scouter_id').eq('event_id', eventId), 'roster');
    return new Set((rows ?? []).map(r => r.scouter_id as number));
}

/** Add or remove scouters from the event's roster. */
export async function setRoster(eventId: number, scouterIds: number[], on: boolean): Promise<void> {
    if (!scouterIds.length) return;
    const sb = getSupabase();
    if (on) must(await sb.from('event_roster').upsert(scouterIds.map(id => ({ event_id: eventId, scouter_id: id })), { onConflict: 'event_id,scouter_id', ignoreDuplicates: true }), 'add to roster');
    else must(await sb.from('event_roster').delete().eq('event_id', eventId).in('scouter_id', scouterIds), 'remove from roster');
}
