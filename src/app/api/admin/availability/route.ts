import { NextResponse } from 'next/server';
import { authErrorResponse, requireCap } from '@/app/lib/auth/session';
import { intParam, jsonError, parseBody, serverError } from '@/app/lib/api-helpers';
import { getActiveEvent, getEvent } from '@/app/lib/db/events';
import { listMatches } from '@/app/lib/db/matches';
import { listScouters } from '@/app/lib/db/scouters';
import { listAssignments } from '@/app/lib/db/assignments';
import { listDaysOff, setDaysOff } from '@/app/lib/db/availability';
import { listExcluded, setScouting } from '@/app/lib/db/roster';
import { getSetting } from '@/app/lib/db/settings';
import { lastAssignChange } from '@/app/lib/db/sync-log';
import { scoutsMatches } from '@/app/lib/auth/permissions';
import { autoAssign, eventDays } from '@/app/lib/assignments/auto-assign';
import { dayKey } from '@/app/lib/assignments/generate';
import { availabilitySchema } from '../scouters/schema';

export const dynamic = 'force-dynamic';

/**
 * Event setup for the Assignments page: the scouters (active, role scouter), who the lead took off this
 * event (everyone else scouts by default), the event days and each scouter's days off, slots per day,
 * and whether the assignments were created yet.
 */
export async function GET(request: Request) {
    try {
        await requireCap('manageScouting');
        const p = new URL(request.url).searchParams.get('event') ?? 'active';
        const event = p === 'active' ? await getActiveEvent() : await getEvent(intParam(p) ?? 0);
        if (!event) return jsonError('No active event.', 404, { reason: 'no_event' });
        const [matches, scouters, daysOff, excluded, assignments, auto, blockSize, lastChange] = await Promise.all([
            listMatches(event.id), listScouters(), listDaysOff(event.id), listExcluded(event.id), listAssignments(event.id),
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
            excluded: scouts.filter(s => excluded.has(s.id)).map(s => s.id),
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
        const firstName = async (id: number) => (await listScouters()).find(x => x.id === id)?.name.split(' ')[0] ?? 'a scouter';
        if (data.scouterIds && data.scouting !== undefined) {
            await setScouting(data.eventId, data.scouterIds, data.scouting);
            if (data.scouting) for (const id of data.scouterIds) await setDaysOff(data.eventId, id, []);
            why.push(data.scouterIds.length > 1 ? (data.scouting ? 'everyone scouting' : 'nobody scouting')
                : `${await firstName(data.scouterIds[0])} ${data.scouting ? 'scouting' : 'taken off the event'}`);
        }
        if (data.scouterId && data.day && data.here !== undefined) {
            // One cell, decided here so two quick clicks can never mix states.
            const event = await getEvent(data.eventId);
            const days = event ? eventDays(event, await listMatches(data.eventId)) : [];
            const excluded = await listExcluded(data.eventId);
            const off = new Set((await listDaysOff(data.eventId)).get(data.scouterId) ?? []);
            if (excluded.has(data.scouterId)) {
                // Was off the whole event: back on, only on this day.
                await setScouting(data.eventId, [data.scouterId], true);
                if (data.here) { off.clear(); for (const d of days) if (d !== data.day) off.add(d); }
            } else if (data.here) off.delete(data.day);
            else off.add(data.day);
            if (days.length && days.every(d => off.has(d))) {
                // Off every day = not scouting this event.
                await setScouting(data.eventId, [data.scouterId], false);
                await setDaysOff(data.eventId, data.scouterId, []);
            } else await setDaysOff(data.eventId, data.scouterId, [...off]);
            why.push(`${await firstName(data.scouterId)} ${data.here ? 'here' : 'off'} on ${data.day}`);
        }
        if (data.scouterId && data.addDayOff) {
            const current = (await listDaysOff(data.eventId)).get(data.scouterId) ?? new Set<string>();
            await setDaysOff(data.eventId, data.scouterId, [...current, data.addDayOff]);
            why.push(`${await firstName(data.scouterId)} not here today`);
        }
        // Rebuilds only once the lead created the assignments (autoAssign checks).
        const result = await autoAssign(data.eventId, why.join(', '));
        return NextResponse.json({ ok: true, rebuild: result });
    } catch (e) {
        return authErrorResponse(e) ?? serverError(e, 'Could not save.');
    }
}
