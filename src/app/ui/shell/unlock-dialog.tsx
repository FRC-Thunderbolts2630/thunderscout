'use client';

import { useState } from 'react';
import { LockClosedIcon } from '@heroicons/react/24/outline';
import { Dialog } from '@/app/ui/primitives/dialog';
import { Button } from '@/app/ui/primitives/button';
import { Field, TextInput } from '@/app/ui/primitives/field';
import { useSession } from '@/app/lib/auth/use-session';
import { api, ApiError } from '@/app/lib/client-api';
import type { Session } from '@/app/lib/types';

export function UnlockDialog({ onClose, onUnlocked }: { onClose: () => void; onUnlocked?: () => void }) {
    const { setSession } = useSession();
    const [passcode, setPasscode] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);

    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        setBusy(true); setError(null);
        try {
            const { session } = await api<{ session: Session }>('/api/auth/elevate', { body: { passcode } });
            setSession(session);
            onUnlocked?.();
            onClose();
        } catch (err) {
            setError(err instanceof ApiError && err.status === 401 ? "That admin passcode didn't work." : err instanceof ApiError && err.status === 0 ? 'You need to be online to unlock admin.' : 'Could not unlock. Try again.');
        } finally {
            setBusy(false);
        }
    };

    return (
        <Dialog
            title="Admin area"
            description="Strategy and admin pages need the admin passcode."
            size="sm"
            onClose={onClose}
            icon={<span className="flex w-10 h-10 items-center justify-center rounded-full bg-brand/15"><LockClosedIcon className="w-5 h-5 text-brand" /></span>}
            footer={
                <>
                    <Button variant="ghost" onClick={onClose}>Cancel</Button>
                    <Button variant="primary" type="submit" form="unlock-form" loading={busy} disabled={!passcode}>Unlock</Button>
                </>
            }
        >
            <form id="unlock-form" onSubmit={submit} className="pb-2">
                <Field label="Admin passcode" htmlFor="admin-passcode" error={error}>
                    <TextInput id="admin-passcode" type="password" autoComplete="current-password" autoFocus value={passcode} onChange={e => setPasscode(e.target.value)} invalid={!!error} />
                </Field>
            </form>
        </Dialog>
    );
}
