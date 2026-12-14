import 'server-only';
import { getSupabase } from '@/app/lib/supabase-server';
import type { EventSummary, Team } from '@/app/lib/types';
import { must, mustRow, rowToEvent } from './rows';
import { getActiveEventId } from './settings';

const COLS = 'id, key, name, year, start_date, end_date, timezone, source, is_demo, demo_now_ordinal, source_event_key, tba_synced_at, statbotics_synced_at, match13_synced_at, assignments_created_at';

export async function listEvents(): Promise<EventSummary[]> {
    const rows = must(await getSupabase().from('events').select(COLS).order('start_date', { ascending: false, nullsFirst: false }).order('id', { ascending: false }), 'events');
    const events = (rows ?? []).map(rowToEvent);
    if (events.length === 0) return events;
    // Counts for the admin list (small tables; three cheap queries).
    const ids = events.map(e => e.id);
    const [teams, matches, reports] = await Promise.all([
        getSupabase().from('event_teams').select('event_id').in('event_id', ids),
        getSupabase().from('matches').select('event_id').in('event_id', ids),
        getSupabase().from('match_reports').select('event_id').in('event_id', ids).neq('status', 'void'),
    ]);
    const count = (rows: { event_id: number }[] | null) => {
        const m = new Map<number, number>();
        for (const r of rows ?? []) m.set(r.event_id, (m.get(r.event_id) ?? 0) + 1);
        return m;
    };
    const t = count(teams.data), mt = count(matches.data), rp = count(reports.data);
    return events.map(e => ({ ...e, teamCount: t.get(e.id) ?? 0, matchCount: mt.get(e.id) ?? 0, reportCount: rp.get(e.id) ?? 0 }));
}

export async function getEvent(id: number): Promise<EventSummary | null> {
    const r = must(await getSupabase().from('events').select(COLS).eq('id', id).maybeSingle(), 'event');
    return r ? rowToEvent(r) : null;
}

export async function getEventByKey(key: string): Promise<EventSummary | null> {
    const r = must(await getSupabase().from('events').select(COLS).eq('key', key).maybeSingle(), 'event by key');
    return r ? rowToEvent(r) : null;
}

export async function getActiveEvent(): Promise<EventSummary | null> {
    const id = await getActiveEventId();
    return id ? getEvent(id) : null;
}

export type EventUpsert = {
    key: string; name: string; year: number; startDate?: string | null; endDate?: string | null; timezone?: string | null;
    source: 'tba' | 'manual'; isDemo?: boolean; sourceEventKey?: string | null;
};

export async function upsertEvent(e: EventUpsert): Promise<EventSummary> {
    const r = mustRow(
        await getSupabase().from('events').upsert({
            key: e.key, name: e.name, year: e.year, start_date: e.startDate ?? null, end_date: e.endDate ?? null, timezone: e.timezone ?? null,
            source: e.source, is_demo: e.isDemo ?? false, source_event_key: e.sourceEventKey ?? null, updated_at: new Date().toISOString(),
        }, { onConflict: 'key' }).select(COLS).single(),
        'upsert event'
    );
    return rowToEvent(r);
}

export async function updateEvent(id: number, patch: Partial<{ name: string; demoNowOrdinal: number | null; tbaSyncedAt: string; statboticsSyncedAt: string; match13SyncedAt: string; assignmentsCreatedAt: string | null; startDate: string | null; endDate: string | null; timezone: string | null }>): Promise<void> {
    const row: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (patch.name !== undefined) row.name = patch.name;
    if (patch.demoNowOrdinal !== undefined) row.demo_now_ordinal = patch.demoNowOrdinal;
    if (patch.tbaSyncedAt !== undefined) row.tba_synced_at = patch.tbaSyncedAt;
    if (patch.statboticsSyncedAt !== undefined) row.statbotics_synced_at = patch.statboticsSyncedAt;
    if (patch.match13SyncedAt !== undefined) row.match13_synced_at = patch.match13SyncedAt;
    if (patch.assignmentsCreatedAt !== undefined) row.assignments_created_at = patch.assignmentsCreatedAt;
    if (patch.startDate !== undefined) row.start_date = patch.startDate;
    if (patch.endDate !== undefined) row.end_date = patch.endDate;
    if (patch.timezone !== undefined) row.timezone = patch.timezone;
    must(await getSupabase().from('events').update(row).eq('id', id), 'update event');
}

export async function deleteEvent(id: number): Promise<void> {
    must(await getSupabase().from('events').delete().eq('id', id), 'delete event');
}

export async function listEventTeams(eventId: number): Promise<Team[]> {
    const rows = must(
        await getSupabase().from('event_teams').select('team_number, teams(number, name, nickname, city, country)').eq('event_id', eventId),
        'event teams'
    );
    return (rows ?? [])
        .map((r: any) => r.teams ?? { number: r.team_number, name: null, nickname: null, city: null, country: null })
        .sort((a: Team, b: Team) => a.number - b.number);
}

export async function upsertTeams(teams: Team[]): Promise<void> {
    if (teams.length === 0) return;
    must(
        await getSupabase().from('teams').upsert(teams.map(t => ({ number: t.number, name: t.name, nickname: t.nickname, city: t.city, country: t.country, updated_at: new Date().toISOString() })), { onConflict: 'number' }),
        'upsert teams'
    );
}

/** Replace the event's team list (teams that have data elsewhere are unaffected: only the join rows change). */
export async function setEventTeams(eventId: number, teamNumbers: number[]): Promise<void> {
    const sb = getSupabase();
    const unique = [...new Set(teamNumbers)];
    // Make sure every team exists in `teams` so the FK holds.
    if (unique.length) {
        must(await sb.from('teams').upsert(unique.map(n => ({ number: n })), { onConflict: 'number', ignoreDuplicates: true }), 'ensure teams');
    }
    must(await sb.from('event_teams').delete().eq('event_id', eventId), 'clear event teams');
    if (unique.length) {
        must(await sb.from('event_teams').insert(unique.map(n => ({ event_id: eventId, team_number: n }))), 'insert event teams');
    }
}

/** Event that owns a match key (`<eventKey>_qm12`). */
export async function getEventByKeyPrefix(matchKey: string): Promise<EventSummary | null> {
    const idx = matchKey.lastIndexOf('_');
    if (idx <= 0) return null;
    return getEventByKey(matchKey.slice(0, idx));
}
