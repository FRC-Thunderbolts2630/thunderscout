import { NextResponse } from 'next/server';
import { authErrorResponse, requireSession } from '@/app/lib/auth/session';
import { intParam, jsonError, serverError } from '@/app/lib/api-helpers';
import { getPitReport, listPitReports } from '@/app/lib/db/reports';

export const dynamic = 'force-dynamic';

/** `?event=<id>[&team=<n>]` */
export async function GET(request: Request) {
    try {
        await requireSession();
        const url = new URL(request.url);
        const eventId = intParam(url.searchParams.get('event'));
        if (!eventId) return jsonError('event is required', 400);
        const team = intParam(url.searchParams.get('team'));
        if (team) return NextResponse.json({ report: await getPitReport(eventId, team) });
        return NextResponse.json({ reports: await listPitReports(eventId) });
    } catch (e) {
        return authErrorResponse(e) ?? serverError(e, 'Could not load pit reports.');
    }
}
