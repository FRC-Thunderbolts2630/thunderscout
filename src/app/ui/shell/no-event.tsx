'use client';

import { can } from '@/app/lib/auth/permissions';
import Link from 'next/link';
import { CalendarDaysIcon } from '@heroicons/react/24/outline';
import { EmptyState } from '@/app/ui/primitives/empty-state';
import { Button } from '@/app/ui/primitives/button';
import { useSession } from '@/app/lib/auth/use-session';

export function NoEvent({ compact }: { compact?: boolean }) {
    const { session } = useSession();
    const admin = can(session?.role, 'manageEvent');
    return (
        <EmptyState
            compact={compact}
            icon={CalendarDaysIcon}
            title="No active event"
            description={admin ? 'Add the competition from The Blue Alliance, or create a demo to try the app.' : 'Ask a scouting lead to set up the event. Once it is active, your matches appear here.'}
            actions={admin ? <Link href="/admin/event"><Button variant="primary" size={compact ? 'md' : 'lg'}>Set up event</Button></Link> : undefined}
        />
    );
}
