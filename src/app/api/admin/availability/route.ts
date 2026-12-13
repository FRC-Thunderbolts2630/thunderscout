import { NextResponse } from 'next/server';
import { authErrorResponse, requireCap } from '@/app/lib/auth/session';
import { intParam, jsonError, parseBody, serverError } from '@/app/lib/api-helpers';
import { getActiveEvent, getEvent } from '@/app/lib/db/events';
import { listMatches } from '@/app/lib/db/matches';
import { listScouters } from '@/app/lib/db/scouters';
import { listAssignments } from '@/app/lib/db/assignments';
import { listDaysOff, setDaysOff } from '@/app/lib/db/availability';
import { getSetting } from '@/app/lib/db/settings';
import { autoAssign, eventDays } from '@/app/lib/assignments/auto-assign';
import { dayKey } from '@/app/lib/assignments/generate';
import { availabilitySchema } from '../scouters/schema';

export const dynamic = 'force-dynamic';

/** Day matrix for the active (or given) event: event days, each user's days off and their workload. */
export async function GET(request: Request) {
    try {
        await requireCap('manageScouting');
        const p = new URL(request.url).searchParams.get('event') ?? 'active';
        const event = p === 'active' ? await getActiveEvent() : await getEvent(intParam(p) ?? 0);
        if (!event) return jsonError('No active event.', 404, { reason: 'no_event' });
        const [matches, scouters, daysOff, assignments, auto, blockSize] = await Promise.all([
            listMatches(event.id), listScouters(), listDaysOff(event.id), listAssignments(event.id),
            getSetting<boolean>('auto_assign', true), getSetting<number>('assign_block_size', 5),
        ]);
        const days = eventDays(event, matches);
        const byId = new Map(matches.map(m => [m.id, m]));
        const slots: Record<number, Record<string, number>> = {};
        for (const a of assignments) {
            const d = dayKey(byId.get(a.matchId)?.scheduledTime, event.timezone) ?? 'unscheduled';
            (slots[a.scouterId] ??= {})[d] = (slots[a.scouterId][d] ?? 0) + 1;
        }
        const perDay = Object.fromEntries(days.map(d => [d, matches.filter(m => dayKey(m.scheduledTime, event.timezone) === d).length]));
        return NextResponse.json({
            event, days, matchesPerDay: perDay, auto, blockSize,
            daysOff: Object.fromEntries(scouters.map(s => [s.id, [...(daysOff.get(s.id) ?? [])]])),
            slots,
        });
    } catch (e) {
        return authErrorResponse(e) ?? serverError(e, 'Could not load availability.');
    }
}

export async function PUT(request: Request) {
    try {
        await requireCap('manageScouting');
        const { data, error } = await parseBody(request, availabilitySchema);
        if (error) return error;
        await setDaysOff(data.eventId, data.scouterId, data.daysOff);
        const result = await autoAssign(data.eventId, 'availability changed');
        return NextResponse.json({ ok: true, rebalance: result });
    } catch (e) {
        return authErrorResponse(e) ?? serverError(e, 'Could not save availability.');
    }
}
