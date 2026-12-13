import { NextResponse } from 'next/server';
import { authErrorResponse, requireSession } from '@/app/lib/auth/session';
import { intParam, jsonError, serverError } from '@/app/lib/api-helpers';
import { getActiveEvent, getEvent } from '@/app/lib/db/events';
import { eventAnalytics } from '@/app/lib/analytics/event-analytics';

export const dynamic = 'force-dynamic';

/** `?event=<id|active>` → aggregates for every team + external stats + pits (no raw reports). */
export async function GET(request: Request) {
    try {
        await requireSession();
        const url = new URL(request.url);
        const p = url.searchParams.get('event') ?? 'active';
        const event = p === 'active' ? await getActiveEvent() : await getEvent(intParam(p) ?? 0);
        if (!event) return jsonError('No active event.', 404, { reason: 'no_event' });
        const { reports: _reports, ...rest } = await eventAnalytics(event);
        return NextResponse.json(rest);
    } catch (e) {
        return authErrorResponse(e) ?? serverError(e, 'Could not compute analytics.');
    }
}
