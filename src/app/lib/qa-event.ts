import 'server-only';
import { cookies } from 'next/headers';
import { getSupabase } from '@/app/lib/supabase-server';

/*
 * End-to-end tests run against the same local database people use. Instead of switching the global
 * active event (which changed what everyone saw during a test run), a test sends the cookie
 * `ts_qa_event=<id>` and only that request sees its own __qa__ event as the active one.
 * Ignored in production unless QA_MODE=1, and only ever honoured for __qa__ events.
 */
export const QA_EVENT_COOKIE = 'ts_qa_event';
export const QA_PREFIX = '__qa__';

export const qaOverrideAllowed = () => process.env.NODE_ENV !== 'production' || process.env.QA_MODE === '1';

/** True when this event was created by the test suite. */
export async function isQaEvent(eventId: number): Promise<boolean> {
    const { data } = await getSupabase().from('events').select('key, name').eq('id', eventId).maybeSingle();
    return !!data && (String(data.key).startsWith(QA_PREFIX) || String(data.name).startsWith(QA_PREFIX));
}

/** The test's own event for this request, or null (no cookie, production, outside a request, or not a test event). */
export async function qaActiveEventOverride(): Promise<number | null> {
    if (!qaOverrideAllowed()) return null;
    let raw: string | undefined;
    try { raw = (await cookies()).get(QA_EVENT_COOKIE)?.value; } catch { return null; /* not in a request */ }
    const id = Number(raw);
    if (!raw || !Number.isInteger(id) || id <= 0) return null;
    return (await isQaEvent(id)) ? id : null;
}
