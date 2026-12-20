import { NextResponse } from 'next/server';
import { authErrorResponse, requireCap } from '@/app/lib/auth/session';
import { intParam, isUniqueViolation, jsonError, parseBody, serverError } from '@/app/lib/api-helpers';
import { getActiveEvent, getEvent } from '@/app/lib/db/events';
import { createPicklist, listPicklists } from '@/app/lib/db/picklists';
import { picklistInputSchema } from './schema';

export const dynamic = 'force-dynamic';

async function eventFrom(request: Request) {
    const p = new URL(request.url).searchParams.get('event') ?? 'active';
    return p === 'active' ? getActiveEvent() : getEvent(intParam(p) ?? 0);
}

/** `?event=<id|active>` → the event's picklists, most recently saved first (no table data). */
export async function GET(request: Request) {
    try {
        await requireCap('picklist');
        const event = await eventFrom(request);
        if (!event) return jsonError('No active event.', 404, { reason: 'no_event' });
        return NextResponse.json({ event: { id: event.id, name: event.name }, picklists: await listPicklists(event.id) });
    } catch (e) {
        return authErrorResponse(e) ?? serverError(e, 'Could not load the picklists.');
    }
}

/** `?event=<id|active>`, body PicklistInput → 201 with the new list (409 name_taken). */
export async function POST(request: Request) {
    try {
        const session = await requireCap('picklist');
        const event = await eventFrom(request);
        if (!event) return jsonError('No active event.', 404, { reason: 'no_event' });
        const { data, error } = await parseBody(request, picklistInputSchema);
        if (error) return error;
        try {
            return NextResponse.json({ picklist: await createPicklist(event.id, data, session.scouterId) }, { status: 201 });
        } catch (e) {
            if (isUniqueViolation(e as { code?: string })) return jsonError(`A picklist named "${data.name}" already exists for this event.`, 409, { reason: 'name_taken' });
            throw e;
        }
    } catch (e) {
        return authErrorResponse(e) ?? serverError(e, 'Could not create the picklist.');
    }
}
