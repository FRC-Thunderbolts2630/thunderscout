'use client';

import { createContext, useContext, useEffect, useState } from 'react';
import { getSyncState, startSyncEngine, subscribeSync, syncNow, type SyncState } from './sync-engine';
import { usePendingCount } from './use-outbox';
import { useOnline } from '@/app/ui/shell/use-online';

type Ctx = SyncState & { online: boolean; pending: number; syncNow: () => Promise<void> };
const SyncCtx = createContext<Ctx>({ syncing: false, lastSyncAt: null, lastError: null, online: true, pending: 0, syncNow: async () => {} });

export const useSync = () => useContext(SyncCtx);

export function SyncProvider({ children }: { children: React.ReactNode }) {
    const [state, setState] = useState<SyncState>(getSyncState());
    const pending = usePendingCount();
    const online = useOnline();
    useEffect(() => { startSyncEngine(); return subscribeSync(setState); }, []);
    return <SyncCtx.Provider value={{ ...state, online, pending, syncNow }}>{children}</SyncCtx.Provider>;
}
