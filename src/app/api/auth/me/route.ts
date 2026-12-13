import { NextResponse } from 'next/server';
import { getSession, withSessionCookie } from '@/app/lib/auth/session';
import { SESSION_COOKIE } from '@/app/lib/auth/jwt';
import { getScouter, touchScouter } from '@/app/lib/db/scouters';

export const dynamic = 'force-dynamic';

/** Who am I. Re-reads the account so a role change or an archive applies on the next refresh. */
export async function GET() {
    const session = await getSession();
    if (!session) return NextResponse.json({ message: 'Sign in first.', reason: 'unauthenticated' }, { status: 401 });
    try {
        const user = await getScouter(session.scouterId);
        if (!user || !user.active) {
            const res = NextResponse.json({ message: 'This account is no longer active.', reason: 'unauthenticated' }, { status: 401 });
            res.cookies.set({ name: SESSION_COOKIE, value: '', path: '/', maxAge: 0 });
            return res;
        }
        touchScouter(user.id).catch(() => { /* best effort */ });
        const fresh = { ...session, role: user.role, name: user.name, username: user.username };
        const res = NextResponse.json({ session: fresh });
        return user.role !== session.role || user.name !== session.name || user.username !== session.username ? withSessionCookie(res, fresh) : res;
    } catch {
        return NextResponse.json({ session }); // database hiccup: keep the signed session
    }
}
