'use client';

import { useCallback, useEffect, useState } from 'react';
import { api, ApiError } from '@/app/lib/client-api';
import type { EventSummary, Role, Station } from '@/app/lib/types';

export type BoardRow = {
    scouterId: number; name: string; role: Role; present: boolean;
    status: 'none' | 'done' | 'now' | 'soon' | 'break'; matchesAway: number; minutesAway: number | null;
    next: { label: string; station: Station; team: number; at: string | null } | null;
    upcoming: number; done: number; covered: number; missed: number;
};
export type Board = {
    event: EventSummary; current: string | null;
    totals: { played: number; scouted: number; missing: number; duplicates: number; slotsPlayed: number; present: number };
    rows: BoardRow[];
    today: string; created: boolean; lastChange: { message: string; at: string } | null;
    missing: { match: string; matchKey: string; station: Station; team: number | undefined; assigned: string | null }[];
};

/** Live scouting board (leads and admins); refreshes every 30 s while the tab is visible. */
export function useBoard(enabled = true) {
    const [data, setData] = useState<Board | null>(null);
    const [noEvent, setNoEvent] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const load = useCallback(async () => {
        try { setData(await api<Board>('/api/admin/board')); setNoEvent(false); setError(null); }
        catch (e) { if (e instanceof ApiError && e.reason === 'no_event') setNoEvent(true); else setError(e instanceof Error ? e.message : 'Could not load'); }
    }, []);
    useEffect(() => {
        if (!enabled) return;
        load();
        const t = setInterval(() => { if (document.visibilityState === 'visible') load(); }, 30_000);
        return () => clearInterval(t);
    }, [enabled, load]);
    return { data, noEvent, error, refresh: load };
}

export const coveragePct = (t: Board['totals']) => (t.slotsPlayed ? Math.round(((t.slotsPlayed - t.missing) / t.slotsPlayed) * 100) : null);
