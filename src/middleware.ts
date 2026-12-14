import { NextResponse, type NextRequest } from 'next/server';
import { SESSION_COOKIE, verifySession } from '@/app/lib/auth/jwt';
import { requiredCap } from '@/app/lib/routes';
import { can } from '@/app/lib/auth/permissions';

// Public: login, auth API, health, cron, service worker, manifest, icons, offline page, and the
// test-only per-browser event switch (/api/qa/event: refuses outside tests, see lib/qa-event.ts).
const PUBLIC = [/^\/login$/, /^\/api\/auth\//, /^\/api\/qa\/event$/, /^\/api\/health$/, /^\/api\/cron\//, /^\/sw\.js$/, /^\/manifest\.webmanifest$/, /^\/offline\.html$/, /^\/icons\//, /^\/icon\.png$/];

export async function middleware(request: NextRequest) {
    const { pathname, search } = request.nextUrl;
    if (PUBLIC.some(re => re.test(pathname))) return NextResponse.next();

    const session = await verifySession(request.cookies.get(SESSION_COOKIE)?.value);
    const isApi = pathname.startsWith('/api/');

    if (!session) {
        if (isApi) return NextResponse.json({ message: 'Sign in first.', reason: 'unauthenticated' }, { status: 401 });
        const url = request.nextUrl.clone();
        url.pathname = '/login';
        url.search = pathname === '/' ? '' : `?next=${encodeURIComponent(pathname + search)}`;
        return NextResponse.redirect(url);
    }

    const cap = requiredCap(pathname);
    if (cap && !can(session.role, cap) && isApi) {
        return NextResponse.json({ message: 'Your role cannot do this.', reason: 'forbidden' }, { status: 403 });
    }
    // Pages: the shell shows a "not available for your role" state in place, so deep links explain themselves.
    return NextResponse.next();
}

export const config = {
    matcher: ['/((?!_next/static|_next/image|favicon.ico|swe-worker-.*\\.js).*)'],
};
