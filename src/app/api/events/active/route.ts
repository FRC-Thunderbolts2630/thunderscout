import { NextResponse } from 'next/server';
import { authErrorResponse, requireSession } from '@/app/lib/auth/session';
import { getActiveEvent } from '@/app/lib/db/events';
import { serverError } from '@/app/lib/api-helpers';

export const dynamic = 'force-dynamic';

export async function GET() {
    try {
        await requireSession();
        const event = await getActiveEvent();
        return NextResponse.json({ event });
    } catch (e) {
        return authErrorResponse(e) ?? serverError(e, 'Could not load the active event.');
    }
}
