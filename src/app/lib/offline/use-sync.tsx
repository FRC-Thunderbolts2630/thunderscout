'use client';

import { createContext, useContext, useEffect, useState } from 'react';
import { getSyncState, resumeAfterSignIn, startSyncEngine, subscribeSent, subscribeSync, syncNow, type SyncState } from './sync-engine';
import { usePendingCount } from './use-outbox';
import { warmOfflineCache } from './warm-cache';
import { useOnline } from '@/app/ui/shell/use-online';
import { useSession } from '@/app/lib/auth/use-session';
import { useToast } from '@/app/ui/primitives/toast';
import { can } from '@/app/lib/auth/permissions';

type Ctx = SyncState & { online: boolean; pending: number; syncNow: () => Promise<void> };
const SyncCtx = createContext<Ctx>({ syncing: false, lastSyncAt: null, lastError: null, online: true, pending: 0, syncNow: async () => {} });

export const useSync = () => useContext(SyncCtx);

export function SyncProvider({ children }: { children: React.ReactNode }) {
    const [state, setState] = useState<SyncState>(getSyncState());
    const pending = usePendingCount();
    const online = useOnline();
    const { session } = useSession();
    const toast = useToast();
    useEffect(() => { startSyncEngine(); return subscribeSync(setState); }, []);
    // Reports that had to wait (no signal) finally went out: say so, wherever the scouter is in the app.
    useEffect(() => subscribeSent(n => toast({ type: 'success', message: n === 1 ? 'Your saved report was sent to the team.' : `${n} saved reports were sent to the team.` })), [toast]);
    // Home-screen app icon: how many reports still wait on this phone (where the phone supports badges).
    useEffect(() => {
        const nav = navigator as Navigator & { setAppBadge?: (n: number) => Promise<void>; clearAppBadge?: () => Promise<void> };
        (pending > 0 ? nav.setAppBadge?.(pending) : nav.clearAppBadge?.())?.catch(() => { /* not allowed */ });
    }, [pending]);

    // Keep the scouting pages in the offline cache: when signed in, whenever the signal comes back, and
    // after a new service worker takes over (a deploy replaces the cached app files).
    const lead = !!session && can(session.role, 'manageScouting');
    const signedIn = !!session;
    const scouterId = session?.scouterId;
    useEffect(() => { if (scouterId) void resumeAfterSignIn(); }, [scouterId]);
    useEffect(() => {
        if (!signedIn) return;
        const warm = () => { void warmOfflineCache({ lead }); };
        const rewarm = () => { void warmOfflineCache({ lead, force: true }); };
        warm();
        window.addEventListener('online', warm);
        navigator.serviceWorker?.addEventListener('controllerchange', rewarm);
        return () => {
            window.removeEventListener('online', warm);
            navigator.serviceWorker?.removeEventListener('controllerchange', rewarm);
        };
    }, [signedIn, lead]);

    return <SyncCtx.Provider value={{ ...state, online, pending, syncNow }}>{children}</SyncCtx.Provider>;
}
