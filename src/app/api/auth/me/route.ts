import { NextResponse } from 'next/server';
import { getSession } from '@/app/lib/auth/session';
import { touchScouter } from '@/app/lib/db/scouters';

export const dynamic = 'force-dynamic';

export async function GET() {
    const session = await getSession();
    if (!session) return NextResponse.json({ message: 'Sign in first.', reason: 'unauthenticated' }, { status: 401 });
    touchScouter(session.scouterId).catch(() => { /* best effort */ });
    return NextResponse.json({ session });
}
