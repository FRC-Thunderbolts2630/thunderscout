import 'server-only';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { SESSION_COOKIE, verifySession } from './jwt';
import type { Session } from '@/app/lib/types';
import { jsonError } from '@/app/lib/api-helpers';
import { can, type Cap } from './permissions';
import { cookieDays, sessionCookieOptions, signSession } from './jwt';

/** Session from the request cookie, or null. */
export async function getSession(): Promise<Session | null> {
    const jar = await cookies();
    return verifySession(jar.get(SESSION_COOKIE)?.value);
}

export class AuthError extends Error {
    constructor(public status: 401 | 403, message: string) { super(message); }
}

export async function requireSession(): Promise<Session> {
    const s = await getSession();
    if (!s) throw new AuthError(401, 'Sign in first.');
    return s;
}

/** Session whose role has the capability, else 401/403. */
export async function requireCap(cap: Cap): Promise<Session> {
    const s = await requireSession();
    if (!can(s.role, cap)) throw new AuthError(403, 'Your role cannot do this.');
    return s;
}

/** Attach a fresh session cookie to a response. */
export async function withSessionCookie(res: NextResponse, session: Session): Promise<NextResponse> {
    const token = await signSession({ sub: String(session.scouterId), name: session.name, username: session.username, role: session.role, dev: session.deviceId, team: session.ourTeam });
    res.cookies.set({ ...sessionCookieOptions(cookieDays(session.role)), value: token });
    return res;
}

/** Turn an AuthError into a JSON response; rethrow anything else. */
export const authErrorResponse = (e: unknown): NextResponse | null =>
    e instanceof AuthError ? jsonError(e.message, e.status, { reason: e.status === 401 ? 'unauthenticated' : 'forbidden' }) : null;
