import { NextResponse } from 'next/server';
import { authErrorResponse, requireCap } from '@/app/lib/auth/session';
import { jsonError, parseBody, serverError } from '@/app/lib/api-helpers';
import { listEvents, upsertEvent, getEventByKey } from '@/app/lib/db/events';
import { getActiveEventId, setSetting } from '@/app/lib/db/settings';
import { syncEvent, ALL_PARTS } from '@/app/lib/integrations/sync';
import { getEvent as tbaGetEvent, TbaError, tbaConfigured } from '@/app/lib/integrations/tba';
import { hasGame } from '@/game';
import { createEventSchema } from './schema';

export const dynamic = 'force-dynamic';

export async function GET() {
    try {
        await requireCap('manageEvent');
        const [events, activeEventId] = await Promise.all([listEvents(), getActiveEventId()]);
        return NextResponse.json({ events, activeEventId, tbaConfigured: tbaConfigured() });
    } catch (e) {
        return authErrorResponse(e) ?? serverError(e, 'Could not load events.');
    }
}

/** Create an event from TBA, by hand, or as a demo built from a past TBA event. */
export async function POST(request: Request) {
    try {
        await requireCap('manageEvent');
        const { data, error } = await parseBody(request, createEventSchema);
        if (error) return error;

        if (data.source === 'manual') {
            if (!hasGame(data.year)) return jsonError(`No game configuration for ${data.year}.`, 400, { reason: 'no_game' });
            const key = `manual-${data.year}-${data.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}-${Date.now().toString(36)}`;
            const event = await upsertEvent({ key, name: data.name, year: data.year, startDate: data.startDate ?? null, endDate: data.endDate ?? null, source: 'manual' });
            if (data.setActive) await setSetting('active_event_id', event.id);
            return NextResponse.json({ event, sync: [] }, { status: 201 });
        }

        let tbaEvent;
        try {
            tbaEvent = await tbaGetEvent(data.key);
        } catch (e) {
            if (e instanceof TbaError) return jsonError(e.message, e.status === 404 ? 404 : 502, { reason: 'tba' });
            throw e;
        }

        if (data.source === 'tba') {
            if (!hasGame(tbaEvent.year)) return jsonError(`No game configuration for ${tbaEvent.year}. Demo events can use the active season instead.`, 400, { reason: 'no_game' });
            const existing = await getEventByKey(data.key);
            const event = existing ?? await upsertEvent({
                key: tbaEvent.key, name: tbaEvent.name, year: tbaEvent.year, startDate: tbaEvent.start_date, endDate: tbaEvent.end_date, timezone: tbaEvent.timezone, source: 'tba',
            });
            const sync = await syncEvent(event.id, ALL_PARTS);
            if (data.setActive) await setSetting('active_event_id', event.id);
            return NextResponse.json({ event, sync }, { status: existing ? 200 : 201 });
        }

        // Demo: real schedule from a past event, simulated scouting with the latest game.
        const { createDemoEvent } = await import('@/app/lib/demo/create');
        const { event, sync } = await createDemoEvent(tbaEvent, data.name);
        if (data.setActive) await setSetting('active_event_id', event.id);
        return NextResponse.json({ event, sync }, { status: 201 });
    } catch (e) {
        return authErrorResponse(e) ?? serverError(e, 'Could not create the event.');
    }
}
