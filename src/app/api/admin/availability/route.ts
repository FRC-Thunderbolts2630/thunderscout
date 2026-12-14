import { NextResponse } from 'next/server';
import { authErrorResponse, requireCap } from '@/app/lib/auth/session';
import { intParam, jsonError, parseBody, serverError } from '@/app/lib/api-helpers';
import { getActiveEvent, getEvent } from '@/app/lib/db/events';
import { listMatches } from '@/app/lib/db/matches';
import { listScouters } from '@/app/lib/db/scouters';
import { listAssignments } from '@/app/lib/db/assignments';
import { listDaysOff, setDaysOff } from '@/app/lib/db/availability';
import { listRoster, setRoster } from '@/app/lib/db/roster';
import { getSetting } from '@/app/lib/db/settings';
import { lastAssignChange } from '@/app/lib/db/sync-log';
import { scoutsMatches } from '@/app/lib/auth/permissions';
import { autoAssign, eventDays } from '@/app/lib/assignments/auto-assign';
import { dayKey } from '@/app/lib/assignments/generate';
import { availabilitySchema } from '../scouters/schema';

export const dynamic = 'force-dynamic';

/**
 * Event setup for the Assignments page: who can scout (active scouters and super scouters), who the lead
 * picked for this event, the event days and each scout's days off, slots per day, and whether the
 * assignments were created yet.
 */
export async function GET(request: Request) {
    try {
        await requireCap('manageScouting');
        const p = new URL(request.url).searchParams.get('event') ?? 'active';
        const event = p === 'active' ? await getActiveEvent() : await getEvent(intParam(p) ?? 0);
        if (!event) return jsonError('No active event.', 404, { reason: 'no_event' });
        const [matches, scouters, daysOff, roster, assignments, auto, blockSize, lastChange] = await Promise.all([
            listMatches(event.id), listScouters(), listDaysOff(event.id), listRoster(event.id), listAssignments(event.id),
            getSetting<boolean>('auto_assign', true), getSetting<number>('assign_block_size', 5), lastAssignChange(event.id),
        ]);
        const days = eventDays(event, matches);
        const byId = new Map(matches.map(m => [m.id, m]));
        const slots: Record<number, Record<string, number>> = {};
        for (const a of assignments) {
            const d = dayKey(byId.get(a.matchId)?.scheduledTime, event.timezone) ?? 'unscheduled';
            (slots[a.scouterId] ??= {})[d] = (slots[a.scouterId][d] ?? 0) + 1;
        }
        const matchesPerDay = Object.fromEntries(days.map(d => [d, matches.filter(m => dayKey(m.scheduledTime, event.timezone) === d).length]));
        const scouts = scouters.filter(s => s.active && scoutsMatches(s.role)).map(s => ({ id: s.id, name: s.name, role: s.role }));
        return NextResponse.json({
            event, days, matchesPerDay, auto, blockSize, scouts, lastChange,
            roster: scouts.filter(s => roster.has(s.id)).map(s => s.id),
            daysOff: Object.fromEntries(scouts.map(s => [s.id, [...(daysOff.get(s.id) ?? [])]])),
            slots, created: !!event.assignmentsCreatedAt, matchCount: matches.length,
        });
    } catch (e) {
        return authErrorResponse(e) ?? serverError(e, 'Could not load the event setup.');
    }
}

export async function PUT(request: Request) {
    try {
        await requireCap('manageScouting');
        const { data, error } = await parseBody(request, availabilitySchema);
        if (error) return error;
        const why: string[] = [];
        if (data.scouterIds && data.scouting !== undefined) {
            await setRoster(data.eventId, data.scouterIds, data.scouting);
            why.push(data.scouting ? 'scouts added' : 'scouts removed');
        }
        if (data.scouterId && data.daysOff) {
            await setDaysOff(data.eventId, data.scouterId, data.daysOff);
            why.push('days changed');
        }
        if (data.scouterId && data.addDayOff) {
            const current = (await listDaysOff(data.eventId)).get(data.scouterId) ?? new Set<string>();
            await setDaysOff(data.eventId, data.scouterId, [...current, data.addDayOff]);
            const who = (await listScouters()).find(x => x.id === data.scouterId)?.name.split(' ')[0] ?? 'a scouter';
            why.push(`${who} not here today`);
        }
        // Rebuilds only once the lead created the assignments (autoAssign checks).
        const result = await autoAssign(data.eventId, why.join(', '));
        return NextResponse.json({ ok: true, rebuild: result });
    } catch (e) {
        return authErrorResponse(e) ?? serverError(e, 'Could not save.');
    }
}
