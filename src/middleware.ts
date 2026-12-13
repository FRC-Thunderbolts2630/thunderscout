import { NextResponse, type NextRequest } from 'next/server';
import { SESSION_COOKIE, verifySession } from '@/app/lib/auth/jwt';
import { requiresAdmin } from '@/app/lib/routes';

// Public: login, auth API, health, cron, service worker, manifest, icons, offline page.
const PUBLIC = [/^\/login$/, /^\/api\/auth\//, /^\/api\/health$/, /^\/api\/cron\//, /^\/sw\.js$/, /^\/manifest\.webmanifest$/, /^\/offline\.html$/, /^\/icons\//, /^\/icon\.png$/];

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

    if (requiresAdmin(pathname) && session.role !== 'admin') {
        if (isApi) return NextResponse.json({ message: 'Admin passcode required.', reason: 'forbidden' }, { status: 403 });
        // Pages render the unlock dialog in place (RequireRole), so deep links survive.
        return NextResponse.next();
    }
    return NextResponse.next();
}

export const config = {
    matcher: ['/((?!_next/static|_next/image|favicon.ico|swe-worker-.*\\.js).*)'],
};
