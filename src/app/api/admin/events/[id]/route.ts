import { NextResponse } from 'next/server';
import { authErrorResponse, requireCap } from '@/app/lib/auth/session';
import { jsonError, parseBody, serverError } from '@/app/lib/api-helpers';
import { deleteEvent, getEvent, updateEvent } from '@/app/lib/db/events';
import { clearSetting, getActiveEventId, getTeamActiveEventId, setSetting } from '@/app/lib/db/settings';
import { listSyncLog } from '@/app/lib/db/sync-log';
import { updateEventSchema } from '../schema';

export const dynamic = 'force-dynamic';

export async function GET(_r: Request, { params }: { params: Promise<{ id: string }> }) {
    try {
        await requireCap('manageEvent');
        const id = Number((await params).id);
        const event = await getEvent(id);
        if (!event) return jsonError('Event not found.', 404);
        const [syncLog, activeEventId] = await Promise.all([listSyncLog(id), getActiveEventId()]);
        return NextResponse.json({ event, syncLog, isActive: activeEventId === id });
    } catch (e) {
        return authErrorResponse(e) ?? serverError(e, 'Could not load the event.');
    }
}

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
    try {
        await requireCap('manageEvent');
        const id = Number((await params).id);
        const { data, error } = await parseBody(request, updateEventSchema);
        if (error) return error;
        const event = await getEvent(id);
        if (!event) return jsonError('Event not found.', 404);
        if (data.name !== undefined || data.demoNowOrdinal !== undefined) {
            await updateEvent(id, { name: data.name, demoNowOrdinal: event.isDemo ? data.demoNowOrdinal : undefined });
        }
        if (data.setActive) await setSetting('active_event_id', id);
        return NextResponse.json({ event: await getEvent(id) });
    } catch (e) {
        return authErrorResponse(e) ?? serverError(e, 'Could not update the event.');
    }
}

export async function DELETE(_r: Request, { params }: { params: Promise<{ id: string }> }) {
    try {
        await requireCap('manageEvent');
        const id = Number((await params).id);
        // Compare with the team-wide setting: a test's per-request event must never clear it.
        const active = await getTeamActiveEventId();
        await deleteEvent(id);
        if (active === id) await clearSetting('active_event_id');
        return new NextResponse(null, { status: 204 });
    } catch (e) {
        return authErrorResponse(e) ?? serverError(e, 'Could not delete the event.');
    }
}
