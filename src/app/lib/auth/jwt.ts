import { SignJWT, jwtVerify } from 'jose';
import type { Role, Session } from '@/app/lib/types';

// Runs in the edge middleware too, so: jose only, no Node crypto.
export const SESSION_COOKIE = 'ts_session';
const SCOUTER_DAYS = 180;
const ADMIN_DAYS = 30;

const secret = () => {
    const s = process.env.AUTH_SECRET;
    if (!s || s.length < 16) throw new Error('AUTH_SECRET is not configured (at least 16 characters).');
    return new TextEncoder().encode(s);
};

export type SessionClaims = {
    sub: string;       // scouter id
    name: string;
    role: Role;
    dev: string;       // device id
    team: number;      // our team
};

export async function signSession(claims: SessionClaims): Promise<string> {
    const days = claims.role === 'admin' ? ADMIN_DAYS : SCOUTER_DAYS;
    return new SignJWT({ name: claims.name, role: claims.role, dev: claims.dev, team: claims.team })
        .setProtectedHeader({ alg: 'HS256' })
        .setSubject(claims.sub)
        .setIssuedAt()
        .setExpirationTime(`${days}d`)
        .sign(secret());
}

export async function verifySession(token: string | undefined | null): Promise<Session | null> {
    if (!token) return null;
    try {
        const { payload } = await jwtVerify(token, secret(), { algorithms: ['HS256'] });
        const role = payload.role === 'admin' ? 'admin' : 'scouter';
        const scouterId = Number(payload.sub);
        if (!Number.isInteger(scouterId) || typeof payload.name !== 'string') return null;
        return {
            scouterId,
            name: payload.name,
            role,
            deviceId: typeof payload.dev === 'string' ? payload.dev : '',
            ourTeam: typeof payload.team === 'number' ? payload.team : 2630,
        };
    } catch {
        return null;
    }
}

export const sessionCookieOptions = (maxAgeDays: number) => ({
    name: SESSION_COOKIE,
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: maxAgeDays * 24 * 60 * 60,
});

export const cookieDays = (role: Role) => (role === 'admin' ? ADMIN_DAYS : SCOUTER_DAYS);
