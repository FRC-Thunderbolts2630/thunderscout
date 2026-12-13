import { NextResponse } from 'next/server';
import { parseBody, serverError } from '@/app/lib/api-helpers';
import { findForAuth, recordLoginFailure } from '@/app/lib/db/scouters';
import { logSync } from '@/app/lib/db/sync-log';
import { LOCK_MINUTES, MAX_ATTEMPTS, minPinLength, verifyPin } from '@/app/lib/auth/pin';
import { startSession } from '@/app/lib/auth/login';
import { loginSchema } from '../schema';

export const dynamic = 'force-dynamic';

const BAD = { message: 'Wrong username or PIN.', reason: 'bad_credentials' };

/** Username + personal PIN. A user without a PIN yet is told to choose one (first login or after a reset). */
export async function POST(request: Request) {
    try {
        const { data, error } = await parseBody(request, loginSchema);
        if (error) return error;
        const user = await findForAuth(data.username);
        if (!user) return NextResponse.json(BAD, { status: 401 });
        if (!user.active) return NextResponse.json({ message: 'This account is archived. Ask a scouting lead.', reason: 'archived' }, { status: 403 });
        if (user.lockedUntil) {
            const seconds = Math.ceil((new Date(user.lockedUntil).getTime() - Date.now()) / 1000);
            return NextResponse.json({ message: `Too many wrong tries. Try again in ${Math.ceil(seconds / 60)} min.`, reason: 'locked', retryAfterSeconds: seconds }, { status: 423 });
        }
        if (user.mustSetPin || !user.pinHash) {
            return NextResponse.json({ mustSetPin: true, name: user.name, minLength: minPinLength(user.role) });
        }
        if (!data.pin) return NextResponse.json({ needsPin: true, name: user.name });
        if (!verifyPin(data.pin, user.pinHash)) {
            const attempts = user.failedAttempts + 1;
            const lock = attempts >= MAX_ATTEMPTS;
            await recordLoginFailure(user.id, lock ? 0 : attempts, lock ? new Date(Date.now() + LOCK_MINUTES * 60_000).toISOString() : null);
            await logSync({ kind: 'auth_fail', eventId: null, status: 'error', message: `${user.username}: wrong PIN (${attempts}/${MAX_ATTEMPTS})${lock ? ', locked' : ''}`, startedAt: new Date().toISOString() });
            return NextResponse.json(lock
                ? { message: `Too many wrong tries. Locked for ${LOCK_MINUTES} minutes.`, reason: 'locked', retryAfterSeconds: LOCK_MINUTES * 60 }
                : { ...BAD, attemptsLeft: MAX_ATTEMPTS - attempts }, { status: lock ? 423 : 401 });
        }
        return await startSession(user, data.deviceId, request.headers.get('user-agent'));
    } catch (e) {
        return serverError(e, 'Could not sign in.');
    }
}
