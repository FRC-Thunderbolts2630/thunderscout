'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRightStartOnRectangleIcon, LockClosedIcon, LockOpenIcon, UserIcon } from '@heroicons/react/24/outline';
import { PageHeader, PageBody } from '@/app/ui/primitives/page-header';
import { Card, CardLabel } from '@/app/ui/primitives/card';
import { Button } from '@/app/ui/primitives/button';
import { Pill } from '@/app/ui/primitives/pill';
import { useSession } from '@/app/lib/auth/use-session';
import { useConfirm } from '@/app/ui/primitives/confirm';
import { api } from '@/app/lib/client-api';
import { UnlockDialog } from '@/app/ui/shell/unlock-dialog';
import type { Session } from '@/app/lib/types';

export default function SettingsPage() {
    const router = useRouter();
    const { session, setSession } = useSession();
    const confirm = useConfirm();
    const [unlock, setUnlock] = useState(false);
    const isAdmin = session?.role === 'admin';

    const signOut = async () => {
        if (!(await confirm({ title: 'Sign out?', message: 'Reports still waiting to upload stay on this device and upload after you sign in again.', confirmLabel: 'Sign out' }))) return;
        await api('/api/auth/logout', { method: 'POST' }).catch(() => {});
        setSession(null);
        router.replace('/login');
    };

    const lockAdmin = async () => {
        const { session: s } = await api<{ session: Session }>('/api/auth/elevate', { method: 'DELETE' });
        setSession(s);
    };

    return (
        <div className="flex flex-col h-full">
            <PageHeader title="Settings" back={{ href: '/', label: 'Home' }} />
            <PageBody>
                <div className="max-w-2xl w-full mx-auto space-y-3">
                    <Card className="p-4 space-y-3">
                        <CardLabel>You</CardLabel>
                        <div className="flex items-center gap-3">
                            <span className="flex w-10 h-10 items-center justify-center rounded-full bg-surface-3"><UserIcon className="w-5 h-5 text-fg-muted" /></span>
                            <div className="min-w-0 flex-1">
                                <div className="font-semibold truncate">{session?.name ?? '…'}</div>
                                <div className="text-sm text-fg-muted">Team {session?.ourTeam ?? 2630}</div>
                            </div>
                            <Pill tone={isAdmin ? 'brand' : 'muted'} dot>{isAdmin ? 'Admin' : 'Scouter'}</Pill>
                        </div>
                        <div className="flex flex-wrap gap-2">
                            {isAdmin
                                ? <Button variant="outline" onClick={lockAdmin}><LockClosedIcon className="w-4 h-4" /> Lock admin</Button>
                                : <Button variant="outline" onClick={() => setUnlock(true)}><LockOpenIcon className="w-4 h-4" /> Unlock admin</Button>}
                            <Button variant="ghost" onClick={signOut}><ArrowRightStartOnRectangleIcon className="w-4 h-4" /> Sign out</Button>
                        </div>
                    </Card>
                    <Card className="p-4 space-y-2">
                        <CardLabel>About</CardLabel>
                        <p className="text-sm text-fg-muted">ThunderScout · FRC 2630 Thunderbolts. Match and pit scouting, analytics and strategy, offline-first.</p>
                    </Card>
                </div>
            </PageBody>
            {unlock && <UnlockDialog onClose={() => setUnlock(false)} />}
        </div>
    );
}
