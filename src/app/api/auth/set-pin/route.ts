import { NextResponse } from 'next/server';
import { jsonError, parseBody, serverError } from '@/app/lib/api-helpers';
import { findForAuth, setPin } from '@/app/lib/db/scouters';
import { hashPin, pinProblem, verifyPin } from '@/app/lib/auth/pin';
import { getSession } from '@/app/lib/auth/session';
import { startSession } from '@/app/lib/auth/login';
import { setPinSchema } from '../schema';

export const dynamic = 'force-dynamic';

/**
 * Two cases: (1) first login or after a reset — `{username, newPin, deviceId}`, allowed only while the
 * account has no PIN, signs the user in; (2) signed-in change — `{currentPin, newPin}`.
 */
export async function POST(request: Request) {
    try {
        const { data, error } = await parseBody(request, setPinSchema);
        if (error) return error;
        const session = await getSession();
        const user = await findForAuth(session ? session.username : data.username ?? '');
        if (!user || !user.active) return jsonError('Account not found.', 404);
        const firstTime = user.mustSetPin || !user.pinHash;
        if (!firstTime) {
            if (!session) return jsonError('Sign in first.', 401, { reason: 'unauthenticated' });
            if (!data.currentPin || !verifyPin(data.currentPin, user.pinHash)) return jsonError('Current PIN is wrong.', 401, { reason: 'bad_credentials' });
        }
        const problem = pinProblem(data.newPin, user.role);
        if (problem) return jsonError(problem, 400, { reason: 'weak_pin' });
        await setPin(user.id, hashPin(data.newPin));
        if (session) return NextResponse.json({ ok: true });
        if (!data.deviceId) return jsonError('deviceId is required.', 400);
        return await startSession(user, data.deviceId, request.headers.get('user-agent'));
    } catch (e) {
        return serverError(e, 'Could not save the PIN.');
    }
}
