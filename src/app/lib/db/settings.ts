import 'server-only';
import { getSupabase } from '@/app/lib/supabase-server';
import { must } from './rows';
import { qaActiveEventOverride } from '@/app/lib/qa-event';

export type SettingKey = 'active_event_id' | 'scouting_open' | 'include_flagged' | 'auto_assign' | 'assign_block_size';

export async function getSetting<T>(key: SettingKey, fallback: T): Promise<T> {
    const res = await getSupabase().from('settings').select('value').eq('key', key).maybeSingle();
    if (res.error) throw new Error(`settings.${key}: ${res.error.message}`);
    return res.data ? (res.data.value as T) : fallback;
}

export async function getSettings(): Promise<Record<string, unknown>> {
    const rows = must(await getSupabase().from('settings').select('key, value'), 'settings');
    return Object.fromEntries((rows ?? []).map(r => [r.key, r.value]));
}

export async function setSetting(key: SettingKey, value: unknown): Promise<void> {
    must(await getSupabase().from('settings').upsert({ key, value, updated_at: new Date().toISOString() }), `settings.${key}`);
}

/** Remove a setting (back to its default). The settings table does not accept a null value. */
export async function clearSetting(key: SettingKey): Promise<void> {
    must(await getSupabase().from('settings').delete().eq('key', key), `settings.${key}`);
}

/** The team-wide active event, ignoring a test's per-request event. Use it before changing the setting. */
export const getTeamActiveEventId = () => getSetting<number | null>('active_event_id', null);

/** The active event: the team-wide setting, or in tests the request's own __qa__ event (lib/qa-event.ts). */
export async function getActiveEventId(): Promise<number | null> {
    return (await qaActiveEventOverride()) ?? getTeamActiveEventId();
}
