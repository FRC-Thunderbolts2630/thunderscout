'use client';

import { useState } from 'react';
import { usePathname } from 'next/navigation';
import { Sidebar } from './sidebar';
import { BottomTabBar } from './bottom-tab-bar';
import { OfflineBanner } from './offline-banner';
import { UnlockDialog } from './unlock-dialog';
import { useSession } from '@/app/lib/auth/use-session';
import { usePendingCount } from '@/app/lib/offline/use-outbox';

// Full-screen forms own their bottom bar; hide the tab bar there.
const FULLSCREEN = [/^\/scout\/[^/]+\/[^/]+$/, /^\/pit\/[^/]+$/];

export function AppShell({ children }: { children: React.ReactNode }) {
    const pathname = usePathname();
    const pendingCount = usePendingCount();
    const { ready } = useSession();
    const [unlock, setUnlock] = useState(false);
    const fullscreen = FULLSCREEN.some(re => re.test(pathname));

    return (
        <div className="flex min-h-dvh">
            {!fullscreen && <Sidebar pendingCount={pendingCount} onLocked={() => setUnlock(true)} />}
            <div className="flex-1 min-w-0 flex flex-col h-dvh overflow-hidden">
                <OfflineBanner />
                <div className={`flex-1 min-h-0 flex flex-col ${fullscreen ? '' : 'pb-14 sm:pb-0'}`} aria-busy={!ready || undefined}>
                    {children}
                </div>
            </div>
            {!fullscreen && <BottomTabBar pendingCount={pendingCount} onLocked={() => setUnlock(true)} />}
            {unlock && <UnlockDialog onClose={() => setUnlock(false)} />}
        </div>
    );
}
