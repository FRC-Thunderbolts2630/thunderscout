'use client';

import { SignalSlashIcon } from '@heroicons/react/24/outline';
import { useOnline } from './use-online';

export function OfflineBanner() {
    const online = useOnline();
    if (online) return null;
    return (
        <div role="status" className="shrink-0 flex items-center gap-2 px-4 sm:px-5 py-2 bg-warn/[0.07] border-b border-warn/20 text-sm text-fg">
            <SignalSlashIcon className="w-4 h-4 text-warn shrink-0" aria-hidden="true" />
            <span>You&apos;re offline · reports are kept on this device and sent when you&apos;re back.</span>
        </div>
    );
}
