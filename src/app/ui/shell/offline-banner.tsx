'use client';

import Link from 'next/link';
import { useLiveQuery } from 'dexie-react-hooks';
import { ExclamationTriangleIcon, SignalSlashIcon } from '@heroicons/react/24/outline';
import { db } from '@/app/lib/offline/db';
import { useOnline } from './use-online';

export function OfflineBanner() {
    const online = useOnline();
    // Reports the server would not take because the sign-in ran out: they wait until someone signs in.
    const needSignIn = useLiveQuery(() => db().outbox.where('status').equals('auth_required').count(), [], 0) ?? 0;
    if (online && needSignIn === 0) return null;
    if (online) {
        return (
            <div role="alert" data-testid="sign-in-banner" className="shrink-0 flex items-center gap-2 px-4 sm:px-5 py-2 bg-warn/[0.07] border-b border-warn/20 text-sm text-fg">
                <ExclamationTriangleIcon className="w-4 h-4 text-warn shrink-0" aria-hidden="true" />
                <span className="flex-1">{needSignIn} report{needSignIn === 1 ? ' is' : 's are'} safe on this phone but not sent: your sign-in ran out.</span>
                <Link href="/login?next=/uploads" className="focus-ring rounded-md font-semibold text-brand underline min-h-11 inline-flex items-center">Sign in</Link>
            </div>
        );
    }
    return (
        <div role="status" className="shrink-0 flex items-center gap-2 px-4 sm:px-5 py-2 bg-warn/[0.07] border-b border-warn/20 text-sm text-fg">
            <SignalSlashIcon className="w-4 h-4 text-warn shrink-0" aria-hidden="true" />
            <span>You&apos;re offline · reports are kept on this device and sent when you&apos;re back.</span>
        </div>
    );
}
