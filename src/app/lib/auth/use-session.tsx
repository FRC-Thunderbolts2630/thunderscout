'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { Session } from '@/app/lib/types';

const KEY = 'thunderscout_session';

type SessionState = {
    session: Session | null;
    /** false until the first /api/auth/me round-trip (or cached session) resolved. */
    ready: boolean;
    refresh: () => Promise<Session | null>;
    setSession: (s: Session | null) => void;
};

const Ctx = createContext<SessionState>({ session: null, ready: false, refresh: async () => null, setSession: () => {} });

export const useSession = () => useContext(Ctx);

const readCache = (): Session | null => {
    try { const raw = localStorage.getItem(KEY); return raw ? JSON.parse(raw) as Session : null; } catch { return null; }
};
const writeCache = (s: Session | null) => {
    try { if (s) localStorage.setItem(KEY, JSON.stringify(s)); else localStorage.removeItem(KEY); } catch { /* ignore */ }
};

/** Forget the cached session without re-rendering, for a sign-out that ends in a full page load. */
export const clearCachedSession = () => writeCache(null);

/**
 * Mirrors the httpOnly session cookie so the UI knows who is signed in, even
 * offline (the cached copy is used until /api/auth/me answers).
 */
export function SessionProvider({ children }: { children: React.ReactNode }) {
    const [session, setSessionState] = useState<Session | null>(null);
    const [ready, setReady] = useState(false);

    const setSession = useCallback((s: Session | null) => { setSessionState(s); writeCache(s); }, []);

    const refresh = useCallback(async () => {
        try {
            const res = await fetch('/api/auth/me', { cache: 'no-store' });
            if (res.status === 401) { setSession(null); return null; }
            if (!res.ok) return readCache();
            const data = await res.json() as { session: Session };
            setSession(data.session);
            return data.session;
        } catch {
            // Offline: keep whatever we cached.
            return readCache();
        }
    }, [setSession]);

    useEffect(() => {
        const cached = readCache();
        if (cached) setSessionState(cached);
        // On the login page with nothing cached there is no session to confirm: skip the 401 round-trip.
        if (!cached && window.location.pathname === '/login') { setReady(true); return; }
        refresh().finally(() => setReady(true));
    }, [refresh]);

    const value = useMemo(() => ({ session, ready, refresh, setSession }), [session, ready, refresh, setSession]);
    return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
