'use client';

import { useState } from 'react';
import { LockClosedIcon } from '@heroicons/react/24/outline';
import { useSession } from '@/app/lib/auth/use-session';
import { Button } from '@/app/ui/primitives/button';
import { EmptyState } from '@/app/ui/primitives/empty-state';
import { UnlockDialog } from './unlock-dialog';
import { PageHeader } from '@/app/ui/primitives/page-header';
import type { Role } from '@/app/lib/types';

/** Renders the unlock dialog in place when the session lacks `role`, so deep links survive. */
export function RequireRole({ role, children, title = 'Admin area' }: { role: Role; children: React.ReactNode; title?: string }) {
    const { session, ready } = useSession();
    const [open, setOpen] = useState(true);
    if (!ready) return <div className="flex-1" aria-busy="true" />;
    if (role === 'scouter' || session?.role === 'admin') return <>{children}</>;
    return (
        <div className="flex flex-col h-dvh">
            <PageHeader title={title} back={{ href: '/', label: 'Home' }} />
            <EmptyState
                icon={LockClosedIcon}
                title="Admin passcode needed"
                description="Strategy and admin pages are for scouting leads and the drive team. Ask a lead for the admin passcode."
                actions={<Button variant="primary" size="lg" onClick={() => setOpen(true)}>Unlock admin</Button>}
            />
            {open && <UnlockDialog onClose={() => setOpen(false)} />}
        </div>
    );
}
