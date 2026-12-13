import { SignJWT, jwtVerify } from 'jose';
import { isStaff } from './permissions';
import type { Role, Session } from '@/app/lib/types';
import { ROLES } from '@/app/lib/types';

// Runs in the edge middleware too, so: jose only, no Node crypto.
export const SESSION_COOKIE = 'ts_session';
const SCOUTER_DAYS = 180;
const STAFF_DAYS = 30;

const secret = () => {
    const s = process.env.AUTH_SECRET;
    if (!s || s.length < 16) throw new Error('AUTH_SECRET is not configured (at least 16 characters).');
    return new TextEncoder().encode(s);
};

export type SessionClaims = {
    sub: string;       // scouter id
    name: string;
    username: string;
    role: Role;
    dev: string;       // device id
    team: number;      // our team
};

export async function signSession(claims: SessionClaims): Promise<string> {
    const days = cookieDays(claims.role);
    return new SignJWT({ name: claims.name, usr: claims.username, role: claims.role, dev: claims.dev, team: claims.team })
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
        const role: Role = ROLES.includes(payload.role as Role) ? (payload.role as Role) : 'scouter';
        const scouterId = Number(payload.sub);
        if (!Number.isInteger(scouterId) || typeof payload.name !== 'string') return null;
        return {
            scouterId,
            name: payload.name,
            username: typeof payload.usr === 'string' ? payload.usr : '',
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

export function cookieDays(role: Role) { return isStaff(role) ? STAFF_DAYS : SCOUTER_DAYS; }
