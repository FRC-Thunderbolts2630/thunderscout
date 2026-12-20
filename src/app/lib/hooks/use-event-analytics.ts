'use client';

import { useCallback, useEffect, useState } from 'react';
import { api, ApiError } from '@/app/lib/client-api';
import type { EventAnalytics } from '@/app/lib/analytics/event-analytics';

export type AnalyticsData = Omit<EventAnalytics, never>;

/** `eventParam`: an event id, 'active', or null to wait (nothing is loaded until it is known). */
export function useEventAnalytics(eventParam: string | null = 'active') {
    const [data, setData] = useState<AnalyticsData | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [noEvent, setNoEvent] = useState(false);
    const [loading, setLoading] = useState(true);
    const load = useCallback(async () => {
        if (eventParam === null) return;
        setLoading(true);
        try { setData(await api<AnalyticsData>(`/api/analytics/event?event=${encodeURIComponent(eventParam)}`)); setError(null); setNoEvent(false); }
        catch (e) { if (e instanceof ApiError && e.reason === 'no_event') setNoEvent(true); else setError(e instanceof Error ? e.message : 'Could not load'); }
        finally { setLoading(false); }
    }, [eventParam]);
    useEffect(() => { load(); }, [load]);
    return { data, error, noEvent, loading, refresh: load };
}
