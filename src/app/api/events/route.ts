import { NextResponse } from 'next/server';
import { authErrorResponse, requireSession } from '@/app/lib/auth/session';
import { listEvents } from '@/app/lib/db/events';
import { getActiveEventId } from '@/app/lib/db/settings';
import { serverError } from '@/app/lib/api-helpers';

export const dynamic = 'force-dynamic';

export async function GET() {
    try {
        await requireSession();
        const [events, activeEventId] = await Promise.all([listEvents(), getActiveEventId()]);
        return NextResponse.json({ events, activeEventId });
    } catch (e) {
        return authErrorResponse(e) ?? serverError(e, 'Could not load events.');
    }
}
