import { NextResponse } from 'next/server';
import { authErrorResponse, requireSession } from '@/app/lib/auth/session';
import { intParam, jsonError, serverError } from '@/app/lib/api-helpers';
import { getActiveEvent, getEvent } from '@/app/lib/db/events';
import { eventAnalytics } from '@/app/lib/analytics/event-analytics';
import { matchesOfTeam } from '@/app/lib/schedule';

export const dynamic = 'force-dynamic';

/** `?event=<id|active>&team=<n>` → one team's aggregate, reports, pit, external, matches. */
export async function GET(request: Request) {
    try {
        await requireSession();
        const url = new URL(request.url);
        const p = url.searchParams.get('event') ?? 'active';
        const team = intParam(url.searchParams.get('team'));
        if (!team) return jsonError('team is required', 400);
        const event = p === 'active' ? await getActiveEvent() : await getEvent(intParam(p) ?? 0);
        if (!event) return jsonError('No active event.', 404, { reason: 'no_event' });
        const a = await eventAnalytics(event);
        return NextResponse.json({
            event,
            team: a.teams.find(t => t.number === team) ?? { number: team, nickname: null },
            aggregate: a.aggregates.find(x => x.team === team) ?? null,
            reports: a.reports.filter(r => r.teamNumber === team).sort((x, y) => (a.matches.find(m => m.key === x.matchKey)?.ordinal ?? 0) - (a.matches.find(m => m.key === y.matchKey)?.ordinal ?? 0)),
            pit: a.pits[team] ?? null,
            external: a.external[team] ?? {},
            matches: matchesOfTeam(a.matches, team),
        });
    } catch (e) {
        return authErrorResponse(e) ?? serverError(e, 'Could not load the team.');
    }
}
