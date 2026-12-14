import { NextResponse } from 'next/server';
import { authErrorResponse, requireSession } from '@/app/lib/auth/session';
import { jsonError, serverError } from '@/app/lib/api-helpers';
import { getEventByKeyPrefix } from '@/app/lib/db/events';
import { eventAnalytics } from '@/app/lib/analytics/event-analytics';
import { predictMatch, predictMatchExternal } from '@/app/lib/analytics/prediction';
import { matchLabel } from '@/app/lib/types';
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
        const external = Object.fromEntries(teams.map(t => [t, a.external[t] ?? {}]));
        const byKey = new Map(a.matches.map(x => [x.key, x]));
        const notes = Object.fromEntries(teams.map(t => [t, a.reports
            .filter(r => r.teamNumber === t && String(r.data.notes ?? '').trim())
            .sort((x, y) => (byKey.get(y.matchKey)?.ordinal ?? 0) - (byKey.get(x.matchKey)?.ordinal ?? 0))
            .slice(0, 3)
            .map(r => ({ matchKey: r.matchKey, label: byKey.get(r.matchKey) ? matchLabel(byKey.get(r.matchKey)!) : r.matchKey, scouter: r.scouterName, text: String(r.data.notes).trim() }))]));
        return NextResponse.json({
            event, match, prediction,
            externalPrediction: predictMatchExternal(external, game, match.redTeams, match.blueTeams),
            notes,
            aggregates: Object.fromEntries(teams.map(t => [t, aggs.get(t) ?? null])),
            pits: Object.fromEntries(teams.map(t => [t, a.pits[t] ?? null])),
            external,
            teamNames: Object.fromEntries(teams.map(t => [t, a.teams.find(x => x.number === t)?.nickname ?? null])),
        });
    } catch (e) {
        return authErrorResponse(e) ?? serverError(e, 'Could not load the match.');
    }
}
