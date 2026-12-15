'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { NoSymbolIcon } from '@heroicons/react/24/outline';
import { Sidebar } from './sidebar';
import { BottomTabBar } from './bottom-tab-bar';
import { OfflineBanner } from './offline-banner';
import { useSession } from '@/app/lib/auth/use-session';
import { usePendingCount } from '@/app/lib/offline/use-outbox';
import { requiredCap } from '@/app/lib/routes';
import { can } from '@/app/lib/auth/permissions';
import { PageHeader } from '@/app/ui/primitives/page-header';
import { EmptyState } from '@/app/ui/primitives/empty-state';
import { Button } from '@/app/ui/primitives/button';
import { ROLE_LABELS } from '@/app/lib/types';

// Full-screen forms own their bottom bar; hide the tab bar there.
const FULLSCREEN = [/^\/scout\/slot$/, /^\/scout\/[^/]+\/[^/]+$/, /^\/pit\/[^/]+$/];

export function AppShell({ children }: { children: React.ReactNode }) {
    const pathname = usePathname();
    const pendingCount = usePendingCount();
    const { session, ready } = useSession();
    const fullscreen = FULLSCREEN.some(re => re.test(pathname));
    const cap = requiredCap(pathname);
    const blocked = ready && !!session && !!cap && !can(session.role, cap);

    return (
        <div className="flex min-h-dvh">
            {!fullscreen && <Sidebar pendingCount={pendingCount} />}
            <div className="flex-1 min-w-0 flex flex-col h-dvh overflow-hidden">
                <OfflineBanner />
                <div className={`flex-1 min-h-0 flex flex-col ${fullscreen ? '' : 'pb-14 sm:pb-0'}`} aria-busy={!ready || undefined}>
                    {blocked ? (
                        <div className="flex flex-col h-full" data-testid="role-blocked">
                            <PageHeader title="Not available" back={{ href: '/', label: 'Home' }} />
                            <EmptyState icon={NoSymbolIcon} title="This page is not part of your role"
                                description={`You are signed in as ${ROLE_LABELS[session!.role]}. Ask a scouting lead or the admin if you need access.`}
                                actions={<Link href="/"><Button variant="primary" size="lg">Back to home</Button></Link>} />
                        </div>
                    ) : children}
                </div>
            </div>
            {!fullscreen && <BottomTabBar pendingCount={pendingCount} />}
        </div>
    );
}
