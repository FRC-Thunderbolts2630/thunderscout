import { NextResponse } from 'next/server';
import { authErrorResponse, requireCap } from '@/app/lib/auth/session';
import { intParam, jsonError, serverError } from '@/app/lib/api-helpers';
import { getActiveEvent, getEvent } from '@/app/lib/db/events';
import { listMatches } from '@/app/lib/db/matches';
import { listAssignments } from '@/app/lib/db/assignments';
import { listMatchReports } from '@/app/lib/db/reports';
import { listScouters } from '@/app/lib/db/scouters';
import { computeCoverage } from '@/app/lib/analytics/coverage';
import { applyDemoClock } from '@/app/lib/bundle';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
    try {
        await requireCap('manageScouting');
        const p = new URL(request.url).searchParams.get('event') ?? 'active';
        const event = p === 'active' ? await getActiveEvent() : await getEvent(intParam(p) ?? 0);
        if (!event) return jsonError('No active event.', 404, { reason: 'no_event' });
        const [matches, assignments, reports, scouters] = await Promise.all([listMatches(event.id), listAssignments(event.id), listMatchReports(event.id, { excludeVoid: true }), listScouters()]);
        const coverage = computeCoverage(applyDemoClock(event, matches), assignments, reports, new Map(scouters.map(s => [s.id, s.name])));
        return NextResponse.json({ event, ...coverage });
    } catch (e) {
        return authErrorResponse(e) ?? serverError(e, 'Could not compute coverage.');
    }
}
