import { NextResponse } from 'next/server';
import { authErrorResponse, requireCap } from '@/app/lib/auth/session';
import { intParam, jsonError, serverError } from '@/app/lib/api-helpers';
import { getActiveEvent, getEvent } from '@/app/lib/db/events';
import { eventAnalytics } from '@/app/lib/analytics/event-analytics';
import { computeSpr } from '@/app/lib/analytics/spr';
import { gameForYear } from '@/game';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
    try {
        await requireCap('manageScouting');
        const p = new URL(request.url).searchParams.get('event') ?? 'active';
        const event = p === 'active' ? await getActiveEvent() : await getEvent(intParam(p) ?? 0);
        if (!event) return jsonError('No active event.', 404, { reason: 'no_event' });
        const a = await eventAnalytics(event);
        const spr = computeSpr(a.matches, a.reports, gameForYear(event.year));
        return NextResponse.json({ event, ...spr, metric: gameForYear(event.year).predictionMetric });
    } catch (e) {
        return authErrorResponse(e) ?? serverError(e, 'Could not compute SPR.');
    }
}
