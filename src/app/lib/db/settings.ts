import 'server-only';
import { getSupabase } from '@/app/lib/supabase-server';
import { must } from './rows';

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

export const getActiveEventId = () => getSetting<number | null>('active_event_id', null);
