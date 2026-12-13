'use client';

import { ToastProvider } from '@/app/ui/primitives/toast';
import { ConfirmProvider } from '@/app/ui/primitives/confirm';
import { SessionProvider } from '@/app/lib/auth/use-session';
import { SyncProvider } from '@/app/lib/offline/use-sync';

export default function Providers({ children }: { children: React.ReactNode }) {
    return (
        <ToastProvider>
            <ConfirmProvider>
                <SessionProvider><SyncProvider>{children}</SyncProvider></SessionProvider>
            </ConfirmProvider>
        </ToastProvider>
    );
}
