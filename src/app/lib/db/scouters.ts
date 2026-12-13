import 'server-only';
import { getSupabase } from '@/app/lib/supabase-server';
import type { Scouter } from '@/app/lib/types';
import { must, mustRow, rowToScouter } from './rows';

const COLS = 'id, name, active, present, is_admin, last_seen_at';

export async function listScouters(opts: { activeOnly?: boolean } = {}): Promise<Scouter[]> {
    let q = getSupabase().from('scouters').select(COLS).order('name');
    if (opts.activeOnly) q = q.eq('active', true);
    return (must(await q, 'scouters') ?? []).map(rowToScouter);
}

export async function getScouter(id: number): Promise<Scouter | null> {
    const r = must(await getSupabase().from('scouters').select(COLS).eq('id', id).maybeSingle(), 'scouter');
    return r ? rowToScouter(r) : null;
}

export async function findScouterByName(name: string): Promise<Scouter | null> {
    const r = must(await getSupabase().from('scouters').select(COLS).ilike('name', name.trim()).maybeSingle(), 'scouter by name');
    return r ? rowToScouter(r) : null;
}

export async function createScouter(name: string, extra: Partial<{ active: boolean; present: boolean; isAdmin: boolean }> = {}): Promise<Scouter> {
    const r = mustRow(
        await getSupabase().from('scouters')
            .insert({ name: name.trim(), active: extra.active ?? true, present: extra.present ?? true, is_admin: extra.isAdmin ?? false, last_seen_at: new Date().toISOString() })
            .select(COLS).single(),
        'create scouter'
    );
    return rowToScouter(r);
}

export async function updateScouter(id: number, patch: Partial<{ name: string; active: boolean; present: boolean; isAdmin: boolean }>): Promise<Scouter> {
    const row: Record<string, unknown> = {};
    if (patch.name !== undefined) row.name = patch.name.trim();
    if (patch.active !== undefined) row.active = patch.active;
    if (patch.present !== undefined) row.present = patch.present;
    if (patch.isAdmin !== undefined) row.is_admin = patch.isAdmin;
    const r = mustRow(await getSupabase().from('scouters').update(row).eq('id', id).select(COLS).single(), 'update scouter');
    return rowToScouter(r);
}

export async function deleteScouter(id: number): Promise<void> {
    must(await getSupabase().from('scouters').delete().eq('id', id), 'delete scouter');
}

export async function touchScouter(id: number): Promise<void> {
    await getSupabase().from('scouters').update({ last_seen_at: new Date().toISOString() }).eq('id', id);
}

export async function touchDevice(deviceId: string, scouterId: number, userAgent: string | null): Promise<void> {
    must(
        await getSupabase().from('devices').upsert({ id: deviceId, scouter_id: scouterId, user_agent: userAgent?.slice(0, 300) ?? null, last_seen_at: new Date().toISOString() }),
        'device'
    );
}
