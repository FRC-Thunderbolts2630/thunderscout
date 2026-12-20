import 'server-only';
import { getSupabase } from '@/app/lib/supabase-server';
import type { PicklistInput, PicklistSummary, SavedPicklist } from '@/app/lib/picklist/types';
import { must } from './rows';

/*
 * Picklists of an event (table event_picklists). A list stores decisions only; the numbers come live
 * from analytics. Saves are optimistic: they name the version they started from.
 */
const COLS = 'id, event_id, name, entries, sort_order, sort_direction, computed_columns, version, updated_at, updater:scouters!event_picklists_updated_by_fkey(name)';

type Row = {
    id: string; event_id: number; name: string; entries: SavedPicklist['data']; sort_order: string; sort_direction: 'asc' | 'desc';
    computed_columns: SavedPicklist['computedColumns']; version: number; updated_at: string; updater: { name: string } | { name: string }[] | null;
};

const updaterName = (u: Row['updater']) => (Array.isArray(u) ? u[0]?.name : u?.name) ?? null;

const toSaved = (r: Row): SavedPicklist => ({
    id: r.id, eventId: r.event_id, name: r.name, data: r.entries ?? [], sortOrder: r.sort_order || 'Picklist Order',
    sortDirection: r.sort_direction || 'asc', computedColumns: r.computed_columns ?? [], version: r.version, updatedAt: r.updated_at,
    updatedByName: updaterName(r.updater),
});

const toDb = (input: PicklistInput) => ({
    name: input.name, entries: input.data, sort_order: input.sortOrder, sort_direction: input.sortDirection, computed_columns: input.computedColumns,
});

export async function listPicklists(eventId: number): Promise<PicklistSummary[]> {
    const rows = must(await getSupabase().from('event_picklists').select('id, name, team_count, updated_at, updater:scouters!event_picklists_updated_by_fkey(name)')
        .eq('event_id', eventId).order('updated_at', { ascending: false }), 'picklists') as unknown as (Pick<Row, 'id' | 'name' | 'updated_at' | 'updater'> & { team_count: number })[];
    return (rows ?? []).map(r => ({ id: r.id, name: r.name, teamCount: r.team_count ?? 0, updatedAt: r.updated_at, updatedByName: updaterName(r.updater) }));
}

export async function getPicklist(id: string): Promise<SavedPicklist | null> {
    const r = must(await getSupabase().from('event_picklists').select(COLS).eq('id', id).maybeSingle(), 'picklist') as unknown as Row | null;
    return r ? toSaved(r) : null;
}

/** Insert; throws with `code` 23505 when the event already has a list with that name. */
export async function createPicklist(eventId: number, input: PicklistInput, scouterId: number): Promise<SavedPicklist> {
    const r = must(await getSupabase().from('event_picklists').insert({ ...toDb(input), event_id: eventId, created_by: scouterId, updated_by: scouterId })
        .select(COLS).single(), 'create picklist') as unknown as Row;
    return toSaved(r);
}

/**
 * Save over `version`. Returns the saved list, 'conflict' (someone saved since; `currentVersion` says
 * which) or null (deleted). With `force` the current version is read first, so the save always lands.
 */
export async function updatePicklist(id: string, input: PicklistInput, version: number, scouterId: number, force = false):
    Promise<SavedPicklist | { conflict: true; currentVersion: number } | null> {
    const db = getSupabase();
    let base = version;
    if (force) {
        const cur = must(await db.from('event_picklists').select('version').eq('id', id).maybeSingle(), 'picklist version') as { version: number } | null;
        if (!cur) return null;
        base = cur.version;
    }
    const r = must(await db.from('event_picklists').update({ ...toDb(input), version: base + 1, updated_by: scouterId, updated_at: new Date().toISOString() })
        .eq('id', id).eq('version', base).select(COLS).maybeSingle(), 'save picklist') as unknown as Row | null;
    if (r) return toSaved(r);
    const cur = must(await db.from('event_picklists').select('version').eq('id', id).maybeSingle(), 'picklist version') as { version: number } | null;
    return cur ? { conflict: true, currentVersion: cur.version } : null;
}

export async function deletePicklist(id: string): Promise<void> {
    must(await getSupabase().from('event_picklists').delete().eq('id', id), 'delete picklist');
}
