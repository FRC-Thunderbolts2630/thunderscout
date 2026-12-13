'use client';

import { Suspense, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import clsx from 'clsx';
import { MagnifyingGlassIcon, UserPlusIcon } from '@heroicons/react/24/outline';
import { LogoMark, Wordmark } from '@/app/ui/primitives/logo';
import { Button } from '@/app/ui/primitives/button';
import { Field, TextInput } from '@/app/ui/primitives/field';
import { api, ApiError } from '@/app/lib/client-api';
import { getDeviceId } from '@/app/lib/device';
import { useSession } from '@/app/lib/auth/use-session';
import type { Session } from '@/app/lib/types';

type Roster = { id: number; name: string }[];

export default function LoginPage() {
    return (
        <Suspense fallback={null}>
            <Login />
        </Suspense>
    );
}

function Login() {
    const router = useRouter();
    const params = useSearchParams();
    const { session, setSession } = useSession();
    const [passcode, setPasscode] = useState('');
    const [roster, setRoster] = useState<Roster | null>(null);
    const [rosterLocked, setRosterLocked] = useState(false);
    const [query, setQuery] = useState('');
    const [picked, setPicked] = useState<string | null>(null);
    const [newName, setNewName] = useState('');
    const [adding, setAdding] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);

    const next = params.get('next') && params.get('next')!.startsWith('/') ? params.get('next')! : '/';

    // Already signed in: skip.
    useEffect(() => { if (session) router.replace(next); }, [session, router, next]);

    const step1 = async (e: React.FormEvent) => {
        e.preventDefault();
        setBusy(true); setError(null);
        try {
            const res = await api<{ scouters: Roster; rosterLocked: boolean }>('/api/auth/login', { body: { passcode, deviceId: getDeviceId() } });
            setRoster(res.scouters);
            setRosterLocked(res.rosterLocked);
        } catch (err) {
            setError(err instanceof ApiError && err.status === 401 ? "That passcode didn't work." : err instanceof ApiError && err.status === 0 ? 'Connect to the internet once to sign in.' : (err as Error).message);
        } finally { setBusy(false); }
    };

    const step2 = async (name: string) => {
        setBusy(true); setError(null);
        try {
            const res = await api<{ session: Session }>('/api/auth/session', { body: { passcode, scouterName: name, deviceId: getDeviceId() } });
            setSession(res.session);
            try { await navigator.storage?.persist?.(); } catch { /* ignore */ }
            router.replace(next);
        } catch (err) {
            setError(err instanceof ApiError ? err.message : 'Could not sign in.');
            setBusy(false);
        }
    };

    const filtered = useMemo(() => (roster ?? []).filter(s => s.name.toLowerCase().includes(query.trim().toLowerCase())), [roster, query]);

    return (
        <div className="relative min-h-dvh flex items-center justify-center px-4 py-10 overflow-hidden">
            <div className="pointer-events-none absolute inset-0" aria-hidden="true">
                <div className="absolute left-1/2 top-1/3 -translate-x-1/2 -translate-y-1/2 h-[28rem] w-[28rem] rounded-full bg-brand/[0.12] blur-3xl" />
                <div className="absolute inset-0 [background-image:linear-gradient(rgb(255_255_255/0.025)_1px,transparent_1px),linear-gradient(90deg,rgb(255_255_255/0.025)_1px,transparent_1px)] [background-size:48px_48px] [mask-image:radial-gradient(ellipse_at_center,black,transparent_70%)]" />
            </div>
            <div className="relative w-full max-w-sm animate-fade-up">
                <div className="flex items-center justify-center gap-3 mb-6">
                    <LogoMark className="w-10 h-10" />
                    <Wordmark className="text-2xl" />
                </div>
                <div className="rounded-2xl border border-line/10 bg-surface p-5 sm:p-6 shadow-pop">
                    {!roster ? (
                        <form onSubmit={step1} className="space-y-4">
                            <div>
                                <h1 className="font-display text-xl font-bold tracking-tight">Welcome, Thunderbolt</h1>
                                <p className="mt-1 text-sm text-fg-muted">Enter the team passcode to start scouting.</p>
                            </div>
                            <Field label="Team passcode" htmlFor="passcode" error={error}>
                                <TextInput id="passcode" type="password" inputMode="numeric" autoComplete="one-time-code" autoFocus value={passcode} onChange={e => setPasscode(e.target.value)} invalid={!!error} />
                            </Field>
                            <Button type="submit" variant="primary" size="lg" className="w-full" loading={busy} disabled={!passcode}>Continue</Button>
                        </form>
                    ) : (
                        <div className="space-y-4">
                            <div>
                                <h1 className="font-display text-xl font-bold tracking-tight">Who are you?</h1>
                                <p className="mt-1 text-sm text-fg-muted">Every report is saved under your name.</p>
                            </div>
                            {roster.length > 5 && (
                                <div className="relative">
                                    <MagnifyingGlassIcon className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-fg-subtle" aria-hidden="true" />
                                    <TextInput aria-label="Find your name" placeholder="Find your name…" value={query} onChange={e => setQuery(e.target.value)} className="pl-9" autoFocus />
                                </div>
                            )}
                            <div role="radiogroup" aria-label="Pick your name" className="grid grid-cols-2 gap-2 max-h-[40vh] overflow-y-auto overscroll-contain -mx-1 px-1 py-1">
                                {filtered.map(s => (
                                    <button key={s.id} type="button" role="radio" aria-checked={picked === s.name} disabled={busy}
                                        onClick={() => { setPicked(s.name); setAdding(false); }}
                                        className={clsx('focus-ring h-11 rounded-xl border px-3 text-sm font-medium truncate transition-colors cursor-pointer',
                                            picked === s.name ? 'border-brand bg-brand/10 text-brand' : 'border-line/10 bg-surface-3 text-fg hover:border-line/25')}>
                                        {s.name}
                                    </button>
                                ))}
                                {filtered.length === 0 && <p className="col-span-2 text-sm text-fg-muted py-2 text-center">No one by that name yet.</p>}
                            </div>
                            {!rosterLocked && (
                                adding ? (
                                    <Field label="Your name" htmlFor="new-name" hint="First name and last initial works well.">
                                        <TextInput id="new-name" autoFocus value={newName} onChange={e => { setNewName(e.target.value); setPicked(null); }} maxLength={40} />
                                    </Field>
                                ) : (
                                    <button type="button" onClick={() => { setAdding(true); setPicked(null); }} className="focus-ring inline-flex items-center gap-1.5 text-sm font-semibold text-brand hover:underline rounded-md">
                                        <UserPlusIcon className="w-4 h-4" aria-hidden="true" /> I&apos;m not on the list
                                    </button>
                                )
                            )}
                            {error && <p className="text-red-400 text-xs" role="alert">{error}</p>}
                            <Button variant="primary" size="lg" className="w-full" loading={busy}
                                disabled={!(picked || (adding && newName.trim().length >= 2))}
                                onClick={() => step2(picked ?? newName.trim())}>
                                Start scouting
                            </Button>
                            <button type="button" onClick={() => { setRoster(null); setPicked(null); setError(null); }} className="focus-ring w-full text-xs text-fg-subtle hover:text-fg rounded-md py-1">Use a different passcode</button>
                        </div>
                    )}
                </div>
                <p className="mt-4 text-center text-xs text-fg-subtle">FRC Team 2630 · Thunderbolts</p>
            </div>
        </div>
    );
}
