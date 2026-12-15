import { NextResponse } from 'next/server';
import { authErrorResponse, requireSession } from '@/app/lib/auth/session';
import { jsonError, serverError } from '@/app/lib/api-helpers';
import { getActiveEvent } from '@/app/lib/db/events';
import { listAssignments } from '@/app/lib/db/assignments';
import { listScouters } from '@/app/lib/db/scouters';
import { listPitReports } from '@/app/lib/db/reports';
import { eventAnalytics } from '@/app/lib/analytics/event-analytics';
import { computeSpr } from '@/app/lib/analytics/spr';
import { computeGame, BADGES, LEVELS, XP } from '@/app/lib/gamification/score';
import { isPlayed } from '@/app/lib/schedule';
import { gameForYear } from '@/game';

export const dynamic = 'force-dynamic';

/** Leaderboard + my game stats for the active event (any signed-in scouter). */
export async function GET() {
    try {
        const session = await requireSession();
        const event = await getActiveEvent();
        if (!event) return jsonError('No active event.', 404, { reason: 'no_event' });
        const [a, assignments, scouters, pits] = await Promise.all([eventAnalytics(event), listAssignments(event.id), listScouters(), listPitReports(event.id)]);
        // eventAnalytics already applies the demo clock to matches and reports.
        const sprResult = computeSpr(a.matches, a.reports, gameForYear(event.year));
        const spr = sprResult.rows;
        // Average official points per robot: the scale that turns SPR (error points) into an accuracy percentage.
        const sprScale = sprResult.alliances.length ? sprResult.alliances.reduce((sum, x) => sum + x.official, 0) / sprResult.alliances.length / 3 : undefined;
        const active = new Set([...a.reports.map(r => r.scouterId), ...assignments.map(x => x.scouterId), ...pits.map(p => p.scouterId), session.scouterId]);
        const stats = computeGame({
            scouters: scouters.filter(s => active.has(s.id)).map(s => ({ id: s.id, name: s.name })),
            matches: a.matches.map(m => ({ key: m.key, ordinal: m.ordinal, played: isPlayed(m) })),
            assignments: assignments.map(x => ({ matchKey: x.matchKey, station: x.station, scouterId: x.scouterId })),
            reports: a.reports.map(r => ({ scouterId: r.scouterId, matchKey: r.matchKey, station: r.station, status: r.status, data: r.data })),
            pits: pits.map(p => ({ scouterId: p.scouterId })),
            spr: spr.map(s => ({ scouterId: s.scouterId, spr: s.spr, alliances: s.alliances })),
            sprScale,
        });
        return NextResponse.json({
            eventId: event.id,
            me: stats.find(s => s.scouterId === session.scouterId) ?? null,
            leaderboard: stats,
            rules: { xp: XP, levels: LEVELS, badges: BADGES },
            computedAt: new Date().toISOString(),
        });
    } catch (e) {
        return authErrorResponse(e) ?? serverError(e, 'Could not load scouter stats.');
    }
}
