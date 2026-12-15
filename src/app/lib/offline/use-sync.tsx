'use client';

import { createContext, useContext, useEffect, useState } from 'react';
import { getSyncState, resumeAfterSignIn, startSyncEngine, subscribeSync, syncNow, type SyncState } from './sync-engine';
import { usePendingCount } from './use-outbox';
import { warmOfflineCache } from './warm-cache';
import { useOnline } from '@/app/ui/shell/use-online';
import { useSession } from '@/app/lib/auth/use-session';
import { can } from '@/app/lib/auth/permissions';

type Ctx = SyncState & { online: boolean; pending: number; syncNow: () => Promise<void> };
const SyncCtx = createContext<Ctx>({ syncing: false, lastSyncAt: null, lastError: null, online: true, pending: 0, syncNow: async () => {} });

export const useSync = () => useContext(SyncCtx);

export function SyncProvider({ children }: { children: React.ReactNode }) {
    const [state, setState] = useState<SyncState>(getSyncState());
    const pending = usePendingCount();
    const online = useOnline();
    const { session } = useSession();
    useEffect(() => { startSyncEngine(); return subscribeSync(setState); }, []);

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
