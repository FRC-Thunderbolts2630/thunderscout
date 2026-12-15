'use client';

import { useState } from 'react';
import { ArrowRightStartOnRectangleIcon, UserIcon } from '@heroicons/react/24/outline';
import { PageHeader, PageBody } from '@/app/ui/primitives/page-header';
import { Card, CardLabel } from '@/app/ui/primitives/card';
import { Button } from '@/app/ui/primitives/button';
import { Field, TextInput } from '@/app/ui/primitives/field';
import { Pill } from '@/app/ui/primitives/pill';
import { useToast } from '@/app/ui/primitives/toast';
import { useSession, clearCachedSession } from '@/app/lib/auth/use-session';
import { useConfirm } from '@/app/ui/primitives/confirm';
import { api, ApiError } from '@/app/lib/client-api';
import { isStaff } from '@/app/lib/auth/permissions';
import { ROLE_LABELS } from '@/app/lib/types';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type OutboxItem } from '@/app/lib/offline/db';
import { isUnsent } from '@/app/lib/offline/outbox';
import { clearWarmedAt } from '@/app/lib/offline/warm-cache';

const digits = (v: string) => v.replace(/\D/g, '');
const pinProps = { type: 'password', inputMode: 'numeric', pattern: '[0-9]*', maxLength: 12 } as const;

export default function SettingsPage() {
    const toast = useToast();
    const { session } = useSession();
    const confirm = useConfirm();
    const [current, setCurrent] = useState('');
    const [next, setNext] = useState('');
    const [repeat, setRepeat] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const [signingOut, setSigningOut] = useState(false);
    // Kept live so the sign-out dialog opens at once (no storage read between the tap and the dialog);
    // undefined only for the first moment after the page opens, then signOut reads storage itself.
    const outbox = useLiveQuery(() => db().outbox.toArray(), []);
    const countMine = (rows: OutboxItem[]) => rows.filter(r => isUnsent(r) && r.report.source !== 'qr' && (r.scouterId === undefined || r.scouterId === session?.scouterId)).length;
    const min = session && isStaff(session.role) ? 6 : 4;

    const signOut = async () => {
        const mine = countMine(outbox ?? await db().outbox.toArray());
        const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
        const message = mine === 0
            ? 'You need signal to sign in again.'
            : offline
                ? `${mine} report${mine === 1 ? ' is' : 's are'} not sent yet and there is no signal, so you cannot sign back in here. They stay on this phone and upload only when you sign in again. Hand them off by QR first (Uploads → Show all as QR code).`
                : `${mine} report${mine === 1 ? ' is' : 's are'} not sent yet. They stay on this phone and upload only when you sign in again.`;
        if (!(await confirm({ title: mine ? 'Sign out with reports not sent?' : 'Sign out?', message, confirmLabel: 'Sign out', danger: mine > 0 }))) return;
        setSigningOut(true);
        // Clearing the httpOnly cookie needs the server, but a slow or dead venue network must not keep the
        // user stuck here: give it a few seconds (keepalive lets it finish after we leave), then go anyway.
        const logout = api('/api/auth/logout', { method: 'POST', keepalive: true }).catch(() => {});
        await Promise.race([logout, new Promise(resolve => setTimeout(resolve, 4000))]);
        // Only the cached copy is cleared: setSession(null) would start a client redirect to /login that the
        // reload below then interrupts, wiping anything already typed there. The full page load is the one
        // navigation, and it drops every bit of the previous user's in-memory state (shared phones).
        clearCachedSession();
        clearWarmedAt();
        window.location.replace('/login');
    };

    const changePin = async (e: React.FormEvent) => {
        e.preventDefault();
        if (next !== repeat) return setError('The two new PINs are not the same.');
        setBusy(true); setError(null);
        try {
            await api('/api/auth/set-pin', { body: { currentPin: current, newPin: next } });
            setCurrent(''); setNext(''); setRepeat('');
            toast({ type: 'success', message: 'PIN changed.' });
        } catch (err) { setError(err instanceof ApiError ? err.message : 'Could not change the PIN.'); }
        finally { setBusy(false); }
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
                                <div className="text-sm text-fg-muted truncate">@{session?.username} · Team {session?.ourTeam ?? 2630}</div>
                            </div>
                            {session && <Pill tone={isStaff(session.role) ? 'brand' : 'muted'} dot testId="role-pill">{ROLE_LABELS[session.role]}</Pill>}
                        </div>
                        <Button variant="ghost" onClick={signOut} loading={signingOut}><ArrowRightStartOnRectangleIcon className="w-4 h-4" /> Sign out</Button>
                    </Card>
                    <Card className="p-4">
                        <form onSubmit={changePin} className="space-y-3">
                            <CardLabel>Change PIN</CardLabel>
                            <div className="grid sm:grid-cols-3 gap-3">
                                <Field label="Current PIN" htmlFor="current-pin"><TextInput id="current-pin" {...pinProps} autoComplete="current-password" value={current} onChange={e => setCurrent(digits(e.target.value))} /></Field>
                                <Field label="New PIN" htmlFor="new-pin" hint={`At least ${min} digits`}><TextInput id="new-pin" {...pinProps} autoComplete="new-password" value={next} onChange={e => setNext(digits(e.target.value))} /></Field>
                                <Field label="Repeat new PIN" htmlFor="repeat-pin"><TextInput id="repeat-pin" {...pinProps} autoComplete="new-password" value={repeat} onChange={e => setRepeat(digits(e.target.value))} /></Field>
                            </div>
                            {error && <p className="text-red-400 text-xs" role="alert">{error}</p>}
                            <Button type="submit" variant="outline" loading={busy} disabled={current.length < 4 || next.length < min || repeat.length < min}>Change PIN</Button>
                        </form>
                    </Card>
                    <Card className="p-4 space-y-2">
                        <CardLabel>About</CardLabel>
                        <p className="text-sm text-fg-muted">ThunderScout · FRC 2630 Thunderbolts. Match and pit scouting, analytics and strategy, offline-first.</p>
                    </Card>
                </div>
            </PageBody>
        </div>
    );
}
