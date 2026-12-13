import { NextResponse } from 'next/server';
import { authErrorResponse, requireCap } from '@/app/lib/auth/session';
import { jsonError, parseBody, serverError } from '@/app/lib/api-helpers';
import { getEvent, setEventTeams, listEventTeams } from '@/app/lib/db/events';
import { deleteMatches, relinkReports, upsertMatches } from '@/app/lib/db/matches';
import { parseSchedule } from '@/app/lib/schedule-parser';
import { manualScheduleSchema } from '../../schema';
import { autoAssign } from '@/app/lib/assignments/auto-assign';

export const dynamic = 'force-dynamic';

/** Paste a schedule for a manual event (or override a TBA one). Teams in the schedule join the event's team list. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
    try {
        await requireCap('manageEvent');
        const id = Number((await params).id);
        const event = await getEvent(id);
        if (!event) return jsonError('Event not found.', 404);
        const { data, error } = await parseBody(request, manualScheduleSchema);
        if (error) return error;
        const { matches, skipped } = parseSchedule(data.text, event.key);
        if (matches.length === 0) return jsonError('No matches found. Use one line per match: match, red1, red2, red3, blue1, blue2, blue3.', 400, { reason: 'empty', skipped });
        if (data.replace) await deleteMatches(id);
        const r = await upsertMatches(id, matches);
        const existing = new Set((await listEventTeams(id)).map(t => t.number));
        for (const m of matches) for (const t of [...m.redTeams, ...m.blueTeams]) existing.add(t);
        await setEventTeams(id, [...existing]);
        await relinkReports(id);
        await autoAssign(id, 'schedule imported');
        return NextResponse.json({ upserted: r.upserted, stale: r.stale, skipped, teams: existing.size });
    } catch (e) {
        return authErrorResponse(e) ?? serverError(e, 'Could not import the schedule.');
    }
}
