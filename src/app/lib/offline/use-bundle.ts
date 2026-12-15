'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { api, ApiError } from '@/app/lib/client-api';
import type { EventBundle } from '@/app/lib/types';
import { db } from './db';

type State = {
    bundle: EventBundle | null;
    /** true while the first load (cache or network) is in flight */
    loading: boolean;
    /** network error on the last refresh; the cached bundle (if any) is still returned */
    error: string | null;
    /** no active event on the server */
    noEvent: boolean;
    fromCache: boolean;
    refresh: () => Promise<void>;
};

const MAX_AGE_MS = 5 * 60_000;

/**
 * The active event's bundle (schedule, teams, assignments, roster), cached in
 * IndexedDB so scouting works offline. Refreshes in the background when the
 * cached copy is older than 5 minutes or on demand.
 */
export function useBundle(): State {
    const [bundle, setBundle] = useState<EventBundle | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [noEvent, setNoEvent] = useState(false);
    const [fromCache, setFromCache] = useState(false);
    const inflight = useRef<Promise<void> | null>(null);

    const refresh = useCallback(async () => {
        if (inflight.current) return inflight.current;
        inflight.current = (async () => {
            try {
                const fresh = await api<EventBundle>('/api/events/active/bundle', { timeoutMs: 15_000 });
                setBundle(fresh); setFromCache(false); setError(null); setNoEvent(false);
                await db().bundles.put({ key: 'active', bundle: fresh, storedAt: new Date().toISOString() });
            } catch (e) {
                if (e instanceof ApiError && e.status === 404 && e.reason === 'no_event') { setNoEvent(true); setBundle(null); await db().bundles.delete('active'); }
                else setError(e instanceof Error ? e.message : 'Could not refresh');
            } finally {
                setLoading(false);
                inflight.current = null;
            }
        })();
        return inflight.current;
    }, []);

    useEffect(() => {
        let cancelled = false;
        (async () => {
            try {
                const cached = await db().bundles.get('active');
                if (cached && !cancelled) { setBundle(cached.bundle); setFromCache(true); setLoading(false); }
                const stale = !cached || Date.now() - new Date(cached.storedAt).getTime() > MAX_AGE_MS;
                if (stale || navigator.onLine) await refresh();
                else setLoading(false);
            } catch {
                await refresh();
            }
        })();
        const onOnline = () => { refresh(); };
        window.addEventListener('online', onOnline);
        return () => { cancelled = true; window.removeEventListener('online', onOnline); };
    }, [refresh]);

    return { bundle, loading, error, noEvent, fromCache, refresh };
}
