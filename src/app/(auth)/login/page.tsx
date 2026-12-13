'use client';

import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { LogoMark, Wordmark } from '@/app/ui/primitives/logo';
import { Button } from '@/app/ui/primitives/button';
import { Field, TextInput } from '@/app/ui/primitives/field';
import { api, ApiError } from '@/app/lib/client-api';
import { getDeviceId } from '@/app/lib/device';
import { useSession } from '@/app/lib/auth/use-session';
import type { Session } from '@/app/lib/types';

type Step = 'user' | 'pin' | 'choose' | 'admin';
type LoginReply = { session?: Session; mustSetPin?: boolean; needsPin?: boolean; name?: string; minLength?: number };

export default function LoginPage() {
    return (
        <Suspense fallback={null}>
            <Login />
        </Suspense>
    );
}

const pinProps = { type: 'password', inputMode: 'numeric', pattern: '[0-9]*', maxLength: 12, className: 'tracking-[0.4em] text-center text-lg' } as const;
const digits = (v: string) => v.replace(/\D/g, '');

function Login() {
    const router = useRouter();
    const params = useSearchParams();
    const { session, setSession } = useSession();
    const [step, setStep] = useState<Step>('user');
    const [username, setUsername] = useState('');
    const [name, setName] = useState('');
    const [minLength, setMinLength] = useState(4);
    const [pin, setPin] = useState('');
    const [pin2, setPin2] = useState('');
    const [passcode, setPasscode] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [lockedUntil, setLockedUntil] = useState<number | null>(null);
    const [, tick] = useState(0);
    const [busy, setBusy] = useState(false);

    const next = params.get('next') && params.get('next')!.startsWith('/') ? params.get('next')! : '/';
    useEffect(() => { if (session) router.replace(next); }, [session, router, next]);

    // Lockout countdown.
    useEffect(() => {
        if (!lockedUntil) return;
        const t = setInterval(() => { if (Date.now() >= lockedUntil) { setLockedUntil(null); setError(null); } else tick(n => n + 1); }, 1000);
        return () => clearInterval(t);
    }, [lockedUntil]);
    const lockLeft = lockedUntil ? Math.max(0, Math.ceil((lockedUntil - Date.now()) / 1000)) : 0;
    const lockText = lockedUntil ? `Too many wrong tries. Try again in ${Math.floor(lockLeft / 60)}:${String(lockLeft % 60).padStart(2, '0')}.` : null;

    const go = (s: Step) => { setStep(s); setPin(''); setPin2(''); setError(null); };
    const signedIn = async (s: Session) => {
        setSession(s);
        try { await navigator.storage?.persist?.(); } catch { /* ignore */ }
        router.replace(next);
    };
    const fail = (err: unknown) => {
        if (err instanceof ApiError && err.status === 0) return setError('Connect to the internet once to sign in.');
        if (err instanceof ApiError && err.reason === 'locked') {
            const seconds = (err.body as { retryAfterSeconds?: number } | undefined)?.retryAfterSeconds ?? 300;
            setLockedUntil(Date.now() + seconds * 1000); setPin('');
            return setError(null);
        }
        if (err instanceof ApiError && err.reason === 'bad_credentials') {
            const left = (err.body as { attemptsLeft?: number } | undefined)?.attemptsLeft;
            setPin('');
            return setError(step === 'user' ? "We don't know that username. Ask your scouting lead." : `Wrong PIN.${left !== undefined ? ` ${left} ${left === 1 ? 'try' : 'tries'} left.` : ''}`);
        }
        setError(err instanceof ApiError ? err.message : 'Could not sign in.');
    };
    const run = async (fn: () => Promise<void>) => {
        setBusy(true); setError(null);
        try { await fn(); } catch (err) { fail(err); } finally { setBusy(false); }
    };

    const submitUser = (e: React.FormEvent) => {
        e.preventDefault();
        run(async () => {
            const r = await api<LoginReply>('/api/auth/login', { body: { username: username.trim().toLowerCase(), deviceId: getDeviceId() } });
            setName(r.name ?? username);
            if (r.mustSetPin) { setMinLength(r.minLength ?? 4); go('choose'); } else go('pin');
        });
    };
    const submitPin = (e: React.FormEvent) => {
        e.preventDefault();
        run(async () => {
            const r = await api<LoginReply>('/api/auth/login', { body: { username: username.trim().toLowerCase(), pin, deviceId: getDeviceId() } });
            if (r.session) await signedIn(r.session);
        });
    };
    const submitChoose = (e: React.FormEvent) => {
        e.preventDefault();
        if (pin !== pin2) return setError('The two PINs are not the same.');
        run(async () => {
            const r = await api<LoginReply>('/api/auth/set-pin', { body: { username: username.trim().toLowerCase(), newPin: pin, deviceId: getDeviceId() } });
            if (r.session) await signedIn(r.session);
        });
    };
    const submitAdmin = (e: React.FormEvent) => {
        e.preventDefault();
        if (pin !== pin2) return setError('The two PINs are not the same.');
        run(async () => {
            const r = await api<LoginReply>('/api/auth/bootstrap', { body: { passcode, username: username.trim().toLowerCase(), name: name.trim() || undefined, pin, deviceId: getDeviceId() } });
            if (r.session) await signedIn(r.session);
        });
    };

    const back = <button type="button" onClick={() => go('user')} className="focus-ring w-full text-xs text-fg-subtle hover:text-fg rounded-md py-2">Use a different username</button>;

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
                    {step === 'user' && (
                        <form onSubmit={submitUser} className="space-y-4">
                            <div>
                                <h1 className="font-display text-xl font-bold tracking-tight">Welcome, Thunderbolts</h1>
                                <p className="mt-1 text-sm text-fg-muted">Sign in with the username your scouting lead gave you.</p>
                            </div>
                            <Field label="Username" htmlFor="username" error={error}>
                                <TextInput id="username" autoFocus autoCapitalize="none" autoCorrect="off" spellCheck={false} autoComplete="username" value={username} onChange={e => setUsername(e.target.value)} invalid={!!error} maxLength={32} />
                            </Field>
                            <Button type="submit" variant="primary" size="lg" className="w-full" loading={busy} disabled={username.trim().length < 2}>Continue</Button>
                            <button type="button" onClick={() => { go('admin'); setName(''); }} className="focus-ring w-full text-xs text-fg-subtle hover:text-fg rounded-md py-2">Set up admin</button>
                        </form>
                    )}
                    {step === 'pin' && (
                        <form onSubmit={submitPin} className="space-y-4">
                            <div>
                                <h1 className="font-display text-xl font-bold tracking-tight">Hi {name.split(' ')[0]}</h1>
                                <p className="mt-1 text-sm text-fg-muted">Enter your PIN.</p>
                            </div>
                            <Field label="PIN" htmlFor="pin" error={lockText ?? error} hint="Forgot it? A scouting lead can reset it.">
                                <TextInput id="pin" {...pinProps} autoFocus autoComplete="current-password" value={pin} onChange={e => setPin(digits(e.target.value))} invalid={!!(lockText ?? error)} disabled={!!lockedUntil} />
                            </Field>
                            <Button type="submit" variant="primary" size="lg" className="w-full" loading={busy} disabled={pin.length < 4 || !!lockedUntil}>Sign in</Button>
                            {back}
                        </form>
                    )}
                    {step === 'choose' && (
                        <form onSubmit={submitChoose} className="space-y-4">
                            <div>
                                <h1 className="font-display text-xl font-bold tracking-tight">Hi {name.split(' ')[0]}, choose your PIN</h1>
                                <p className="mt-1 text-sm text-fg-muted">At least {minLength} digits. You will use it every time you sign in.</p>
                            </div>
                            <Field label="New PIN" htmlFor="new-pin">
                                <TextInput id="new-pin" {...pinProps} autoFocus autoComplete="new-password" value={pin} onChange={e => setPin(digits(e.target.value))} />
                            </Field>
                            <Field label="Repeat PIN" htmlFor="repeat-pin" error={error}>
                                <TextInput id="repeat-pin" {...pinProps} autoComplete="new-password" value={pin2} onChange={e => setPin2(digits(e.target.value))} invalid={!!error} />
                            </Field>
                            <Button type="submit" variant="primary" size="lg" className="w-full" loading={busy} disabled={pin.length < minLength || pin2.length < minLength}>Save PIN and sign in</Button>
                            {back}
                        </form>
                    )}
                    {step === 'admin' && (
                        <form onSubmit={submitAdmin} className="space-y-4">
                            <div>
                                <h1 className="font-display text-xl font-bold tracking-tight">Set up admin</h1>
                                <p className="mt-1 text-sm text-fg-muted">For the first admin account, or when the admin forgot the PIN. Needs the admin passcode from the server settings.</p>
                            </div>
                            <Field label="Admin passcode" htmlFor="admin-passcode">
                                <TextInput id="admin-passcode" type="password" autoFocus autoComplete="off" value={passcode} onChange={e => setPasscode(e.target.value)} />
                            </Field>
                            <div className="grid grid-cols-2 gap-2">
                                <Field label="Username" htmlFor="admin-username">
                                    <TextInput id="admin-username" autoCapitalize="none" autoCorrect="off" spellCheck={false} autoComplete="username" value={username} onChange={e => setUsername(e.target.value)} maxLength={32} />
                                </Field>
                                <Field label="Your name" htmlFor="admin-name">
                                    <TextInput id="admin-name" value={name} onChange={e => setName(e.target.value)} maxLength={40} />
                                </Field>
                            </div>
                            <div className="grid grid-cols-2 gap-2">
                                <Field label="New PIN" htmlFor="admin-pin" hint="At least 6 digits">
                                    <TextInput id="admin-pin" {...pinProps} autoComplete="new-password" value={pin} onChange={e => setPin(digits(e.target.value))} />
                                </Field>
                                <Field label="Repeat PIN" htmlFor="admin-pin2">
                                    <TextInput id="admin-pin2" {...pinProps} autoComplete="new-password" value={pin2} onChange={e => setPin2(digits(e.target.value))} />
                                </Field>
                            </div>
                            {error && <p className="text-red-400 text-xs" role="alert">{error}</p>}
                            <Button type="submit" variant="primary" size="lg" className="w-full" loading={busy} disabled={!passcode || username.trim().length < 2 || pin.length < 6 || pin2.length < 6}>Create admin and sign in</Button>
                            <button type="button" onClick={() => go('user')} className="focus-ring w-full text-xs text-fg-subtle hover:text-fg rounded-md py-2">Back to sign in</button>
                        </form>
                    )}
                </div>
                <p className="mt-4 text-center text-xs text-fg-subtle">FRC Team 2630 · Thunderbolts</p>
            </div>
        </div>
    );
}
