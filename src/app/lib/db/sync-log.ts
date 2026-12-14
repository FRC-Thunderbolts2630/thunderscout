import 'server-only';
import { getSupabase } from '@/app/lib/supabase-server';
import { must } from './rows';

export type SyncLogEntry = { id: number; kind: string; eventId: number | null; status: 'ok' | 'error'; message: string | null; rows: number | null; startedAt: string; finishedAt: string | null };

export async function logSync(entry: { kind: string; eventId: number | null; status: 'ok' | 'error'; message?: string; rows?: number; startedAt: string }): Promise<void> {
    await getSupabase().from('sync_log').insert({
        kind: entry.kind, event_id: entry.eventId, status: entry.status, message: entry.message ?? null, rows: entry.rows ?? null,
        started_at: entry.startedAt, finished_at: new Date().toISOString(),
    });
}

/** Last automatic-assignment note for an event ("10:42 · availability changed: Noa +2"). */
export async function lastAssignChange(eventId: number): Promise<{ message: string; at: string } | null> {
    const rows = must(await getSupabase().from('sync_log').select('message, started_at').eq('event_id', eventId).eq('kind', 'auto_assign').order('started_at', { ascending: false }).limit(1), 'last assign change');
    const r = rows?.[0];
    return r ? { message: r.message ?? '', at: r.started_at } : null;
}

export async function listSyncLog(eventId: number, limit = 30): Promise<SyncLogEntry[]> {
    const rows = must(await getSupabase().from('sync_log').select('id, kind, event_id, status, message, rows, started_at, finished_at').eq('event_id', eventId).order('started_at', { ascending: false }).limit(limit), 'sync log');
    return (rows ?? []).map(r => ({ id: r.id, kind: r.kind, eventId: r.event_id, status: r.status, message: r.message, rows: r.rows, startedAt: r.started_at, finishedAt: r.finished_at }));
}
