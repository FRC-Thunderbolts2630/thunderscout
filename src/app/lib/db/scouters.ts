import 'server-only';
import { getSupabase } from '@/app/lib/supabase-server';
import type { Role, Scouter } from '@/app/lib/types';
import { must, mustRow, rowToScouter } from './rows';

const COLS = 'id, name, username, role, active, present, must_set_pin, locked_until, last_seen_at';

/** Display name → a username suggestion: "Noa Levi" → "noa.levi". */
export const slugUsername = (name: string) =>
    name.trim().toLowerCase().replace(/\s+/g, '.').replace(/[^a-z0-9._-]/g, '').replace(/^\.+|\.+$/g, '') || 'user';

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

/** Row with the secret columns, for the login routes only. */
export type AuthRow = Scouter & { pinHash: string | null; failedAttempts: number; lockedUntilRaw: string | null };

export async function findForAuth(username: string): Promise<AuthRow | null> {
    const r = must(await getSupabase().from('scouters').select(`${COLS}, pin_hash, failed_attempts`).ilike('username', username.trim().replace(/[%_]/g, m => `\\${m}`)).maybeSingle(), 'scouter for auth') as Record<string, any> | null;
    return r ? { ...rowToScouter(r), pinHash: r.pin_hash, failedAttempts: r.failed_attempts ?? 0, lockedUntilRaw: r.locked_until } : null;
}

export async function createScouter(input: { name: string; username?: string; role?: Role; active?: boolean; present?: boolean; pinHash?: string }): Promise<Scouter> {
    const r = mustRow(
        await getSupabase().from('scouters').insert({
            name: input.name.trim(), username: (input.username ?? slugUsername(input.name)).toLowerCase(), role: input.role ?? 'scouter',
            active: input.active ?? true, present: input.present ?? true,
            pin_hash: input.pinHash ?? null, must_set_pin: !input.pinHash, is_admin: input.role === 'admin',
        }).select(COLS).single(),
        'create scouter'
    );
    return rowToScouter(r);
}

export async function updateScouter(id: number, patch: Partial<{ name: string; username: string; role: Role; active: boolean; present: boolean }>): Promise<Scouter> {
    const row: Record<string, unknown> = {};
    if (patch.name !== undefined) row.name = patch.name.trim();
    if (patch.username !== undefined) row.username = patch.username.toLowerCase();
    if (patch.role !== undefined) { row.role = patch.role; row.is_admin = patch.role === 'admin'; }
    if (patch.active !== undefined) row.active = patch.active;
    if (patch.present !== undefined) row.present = patch.present;
    const r = mustRow(await getSupabase().from('scouters').update(row).eq('id', id).select(COLS).single(), 'update scouter');
    return rowToScouter(r);
}

export async function setPin(id: number, pinHash: string): Promise<void> {
    must(await getSupabase().from('scouters').update({ pin_hash: pinHash, must_set_pin: false, failed_attempts: 0, locked_until: null }).eq('id', id), 'set pin');
}

/** Forget the PIN: the user chooses a new one at next login. Also clears a lockout. */
export async function resetPin(id: number): Promise<void> {
    must(await getSupabase().from('scouters').update({ pin_hash: null, must_set_pin: true, failed_attempts: 0, locked_until: null }).eq('id', id), 'reset pin');
}

export async function recordLoginFailure(id: number, attempts: number, lockedUntil: string | null): Promise<void> {
    must(await getSupabase().from('scouters').update({ failed_attempts: attempts, locked_until: lockedUntil }).eq('id', id), 'login failure');
}

export async function recordLoginSuccess(id: number): Promise<void> {
    await getSupabase().from('scouters').update({ failed_attempts: 0, locked_until: null, last_seen_at: new Date().toISOString() }).eq('id', id);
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
