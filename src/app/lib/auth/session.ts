import 'server-only';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { SESSION_COOKIE, verifySession } from './jwt';
import type { Session } from '@/app/lib/types';
import { jsonError } from '@/app/lib/api-helpers';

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

export async function requireAdmin(): Promise<Session> {
    const s = await requireSession();
    if (s.role !== 'admin') throw new AuthError(403, 'Admin passcode required.');
    return s;
}

/** Turn an AuthError into a JSON response; rethrow anything else. */
export const authErrorResponse = (e: unknown): NextResponse | null =>
    e instanceof AuthError ? jsonError(e.message, e.status, { reason: e.status === 401 ? 'unauthenticated' : 'forbidden' }) : null;
