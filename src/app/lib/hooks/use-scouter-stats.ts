'use client';

import { useCallback, useEffect, useState } from 'react';
import { api } from '@/app/lib/client-api';
import type { BadgeId, LevelInfo, ScouterStats } from '@/app/lib/gamification/score';

export type StatsResponse = {
    eventId: number;
    me: ScouterStats | null;
    leaderboard: ScouterStats[];
    rules: { xp: Record<string, number>; levels: { xp: number; title: string }[]; badges: { id: BadgeId; label: string; description: string }[] };
    computedAt: string;
};
export type { ScouterStats, LevelInfo, BadgeId };

const KEY = 'thunderscout_stats';

/** Leaderboard + my stats; the last copy is kept on the device so the game shows offline too. */
export function useScouterStats() {
    const [data, setData] = useState<StatsResponse | null>(null);
    const [loading, setLoading] = useState(true);
    const refresh = useCallback(async () => {
        try {
            const fresh = await api<StatsResponse>('/api/scouters/stats');
            setData(fresh);
            try { localStorage.setItem(KEY, JSON.stringify(fresh)); } catch { /* ignore */ }
        } catch { /* offline or no event: keep the cached copy */ }
        finally { setLoading(false); }
    }, []);
    useEffect(() => {
        try { const raw = localStorage.getItem(KEY); if (raw) setData(JSON.parse(raw)); } catch { /* ignore */ }
        refresh();
        const onOnline = () => refresh();
        window.addEventListener('online', onOnline);
        return () => window.removeEventListener('online', onOnline);
    }, [refresh]);
    return { data, me: data?.me ?? null, loading, refresh };
}

/** The cached "me" before a fresh fetch, used to detect a level-up after submitting. */
export function cachedMe(): ScouterStats | null {
    try { const raw = localStorage.getItem(KEY); return raw ? (JSON.parse(raw) as StatsResponse).me : null; } catch { return null; }
}
