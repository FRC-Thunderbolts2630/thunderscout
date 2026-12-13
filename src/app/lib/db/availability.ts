import 'server-only';
import { getSupabase } from '@/app/lib/supabase-server';
import { must } from './rows';

/** scouter → set of days (YYYY-MM-DD) they are NOT at the event. */
export async function listDaysOff(eventId: number): Promise<Map<number, Set<string>>> {
    const rows = must(await getSupabase().from('scouter_days_off').select('scouter_id, day').eq('event_id', eventId), 'days off');
    const out = new Map<number, Set<string>>();
    for (const r of rows ?? []) { if (!out.has(r.scouter_id)) out.set(r.scouter_id, new Set()); out.get(r.scouter_id)!.add(r.day); }
    return out;
}

export async function setDaysOff(eventId: number, scouterId: number, days: string[]): Promise<void> {
    const sb = getSupabase();
    must(await sb.from('scouter_days_off').delete().eq('event_id', eventId).eq('scouter_id', scouterId), 'clear days off');
    if (days.length) must(await sb.from('scouter_days_off').insert([...new Set(days)].map(day => ({ event_id: eventId, scouter_id: scouterId, day }))), 'insert days off');
}
