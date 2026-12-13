import { NextResponse } from 'next/server';
import { authErrorResponse, requireSession } from '@/app/lib/auth/session';
import { getActiveEvent, getEvent } from '@/app/lib/db/events';
import { buildBundle } from '@/app/lib/bundle';
import { jsonError, serverError } from '@/app/lib/api-helpers';

export const dynamic = 'force-dynamic';

/** `/api/events/active/bundle` or `/api/events/<id>/bundle`. Cached by the service worker for offline use. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
    try {
        const session = await requireSession();
        const { id } = await params;
        const event = id === 'active' ? await getActiveEvent() : await getEvent(Number(id));
        if (!event) return jsonError(id === 'active' ? 'No active event. Ask an admin to set one up.' : 'Event not found.', 404, { reason: 'no_event' });
        return NextResponse.json(await buildBundle(event, session));
    } catch (e) {
        return authErrorResponse(e) ?? serverError(e, 'Could not build the event bundle.');
    }
}
