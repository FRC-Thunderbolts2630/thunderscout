import 'server-only';
import { getSupabase } from '@/app/lib/supabase-server';
import type { ExternalStats } from '@/game/types';
import { must } from './rows';

export type ExternalSource = 'tba_rankings' | 'tba_oprs' | 'tba_coprs' | 'statbotics' | 'match13';

const FIELD: Record<ExternalSource, keyof ExternalStats> = {
    tba_rankings: 'rankings', tba_oprs: 'oprs', tba_coprs: 'coprs', statbotics: 'statbotics', match13: 'match13',
};

export async function upsertExternal(eventId: number, source: ExternalSource, byTeam: Record<number, Record<string, unknown>>): Promise<number> {
    const rows = Object.entries(byTeam).map(([team, data]) => ({ event_id: eventId, team_number: Number(team), source, data, fetched_at: new Date().toISOString() }));
    for (let i = 0; i < rows.length; i += 200) {
        must(await getSupabase().from('external_team_stats').upsert(rows.slice(i, i + 200), { onConflict: 'event_id,team_number,source' }), 'upsert external');
    }
    return rows.length;
}

/** All external stats for an event, keyed by team. */
export async function listExternal(eventId: number): Promise<Map<number, ExternalStats>> {
    const rows = must(await getSupabase().from('external_team_stats').select('team_number, source, data').eq('event_id', eventId), 'external');
    const out = new Map<number, ExternalStats>();
    for (const r of rows ?? []) {
        const cur = out.get(r.team_number) ?? {};
        cur[FIELD[r.source as ExternalSource]] = r.data as Record<string, unknown>;
        out.set(r.team_number, cur);
    }
    return out;
}
