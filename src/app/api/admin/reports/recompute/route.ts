import { NextResponse } from 'next/server';
import { authErrorResponse, requireCap } from '@/app/lib/auth/session';
import { jsonError, serverError } from '@/app/lib/api-helpers';
import { listMatchReports, updateMatchReport } from '@/app/lib/db/reports';
import { gameForYear } from '@/game';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/** Re-derive every report of an event after a game-module change. `?event=<id>` */
export async function POST(request: Request) {
    try {
        await requireCap('manageScouting');
        const eventId = Number(new URL(request.url).searchParams.get('event'));
        if (!eventId) return jsonError('event is required', 400);
        const reports = await listMatchReports(eventId);
        let n = 0;
        for (const r of reports) {
            const game = gameForYear(r.gameYear);
            const parsed = game.answersSchema.safeParse(r.data);
            if (!parsed.success) continue;
            await updateMatchReport(r.id, { derived: game.computeDerived(parsed.data) });
            n++;
        }
        return NextResponse.json({ recomputed: n, total: reports.length });
    } catch (e) {
        return authErrorResponse(e) ?? serverError(e, 'Recompute failed.');
    }
}
