import { NextResponse } from 'next/server';
import { parseBody, serverError } from '@/app/lib/api-helpers';
import { isAdminPasscode } from '@/app/lib/auth/passcodes';
import { cookieDays, sessionCookieOptions, signSession } from '@/app/lib/auth/jwt';
import { authErrorResponse, requireSession } from '@/app/lib/auth/session';
import { elevateSchema } from '../schema';
import type { Session } from '@/app/lib/types';

export const dynamic = 'force-dynamic';

/** Admin passcode -> re-issue the cookie with role admin (or drop back to scouter with `{passcode: ""}` ... use /lock). */
export async function POST(request: Request) {
    try {
        const current = await requireSession();
        const { data, error } = await parseBody(request, elevateSchema);
        if (error) return error;
        if (!isAdminPasscode(data.passcode)) {
            return NextResponse.json({ message: "That admin passcode didn't work.", reason: 'bad_passcode' }, { status: 401 });
        }
        const session: Session = { ...current, role: 'admin' };
        const token = await signSession({ sub: String(session.scouterId), name: session.name, role: 'admin', dev: session.deviceId, team: session.ourTeam });
        const res = NextResponse.json({ session });
        res.cookies.set({ ...sessionCookieOptions(cookieDays('admin')), value: token });
        return res;
    } catch (e) {
        return authErrorResponse(e) ?? serverError(e, 'Could not unlock admin.');
    }
}

/** Lock admin again: re-issue as scouter. */
export async function DELETE() {
    try {
        const current = await requireSession();
        const session: Session = { ...current, role: 'scouter' };
        const token = await signSession({ sub: String(session.scouterId), name: session.name, role: 'scouter', dev: session.deviceId, team: session.ourTeam });
        const res = NextResponse.json({ session });
        res.cookies.set({ ...sessionCookieOptions(cookieDays('scouter')), value: token });
        return res;
    } catch (e) {
        return authErrorResponse(e) ?? serverError(e, 'Could not lock admin.');
    }
}
