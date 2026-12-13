import { NextResponse } from 'next/server';
import { authErrorResponse, requireSession } from '@/app/lib/auth/session';
import { jsonError, serverError } from '@/app/lib/api-helpers';
import { getEventByKeyPrefix } from '@/app/lib/db/events';
import { eventAnalytics } from '@/app/lib/analytics/event-analytics';
import { predictMatch } from '@/app/lib/analytics/prediction';
import { gameForYear } from '@/game';

export const dynamic = 'force-dynamic';

/** `?key=<matchKey>` → the match, per-team aggregates for both alliances, prediction, pits. */
export async function GET(request: Request) {
    try {
        await requireSession();
        const key = new URL(request.url).searchParams.get('key');
        if (!key) return jsonError('key is required', 400);
        const event = await getEventByKeyPrefix(key);
        if (!event) return jsonError('Match not found.', 404);
        const a = await eventAnalytics(event);
        const match = a.matches.find(m => m.key === key);
        if (!match) return jsonError('Match not found.', 404);
        const game = gameForYear(event.year);
        const aggs = new Map(a.aggregates.map(x => [x.team, x]));
        const prediction = predictMatch(aggs, game, match.redTeams, match.blueTeams);
        const teams = [...match.redTeams, ...match.blueTeams];
        return NextResponse.json({
            event, match, prediction,
            aggregates: Object.fromEntries(teams.map(t => [t, aggs.get(t) ?? null])),
            pits: Object.fromEntries(teams.map(t => [t, a.pits[t] ?? null])),
            external: Object.fromEntries(teams.map(t => [t, a.external[t] ?? {}])),
            teamNames: Object.fromEntries(teams.map(t => [t, a.teams.find(x => x.number === t)?.nickname ?? null])),
        });
    } catch (e) {
        return authErrorResponse(e) ?? serverError(e, 'Could not load the match.');
    }
}
