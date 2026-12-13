import 'server-only';
import { createClient, SupabaseClient } from '@supabase/supabase-js';

// Server-only Supabase client. Uses the service-role key, so it must never be
// imported from a client component ('server-only' makes that a build error).
// Same pattern (and same project) as ThunderPick.
let client: SupabaseClient | null = null;

export function getSupabase(): SupabaseClient {
    if (client) return client;
    const url = process.env.SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !key) {
        throw new Error('Supabase is not configured: set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.');
    }
    client = createClient(url, key, { auth: { persistSession: false } });
    return client;
}
