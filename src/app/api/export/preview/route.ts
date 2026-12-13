import { NextResponse } from 'next/server';
import { authErrorResponse, requireCap } from '@/app/lib/auth/session';
import { intParam, jsonError, serverError } from '@/app/lib/api-helpers';
import { getActiveEvent, getEvent } from '@/app/lib/db/events';
import { buildPicklistTable } from '@/app/lib/export/picklist-csv';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
    try {
        await requireCap('strategy');
        const url = new URL(request.url);
        const p = url.searchParams.get('event') ?? 'active';
        const event = p === 'active' ? await getActiveEvent() : await getEvent(intParam(p) ?? 0);
        if (!event) return jsonError('No active event.', 404, { reason: 'no_event' });
        const mode = (['mean', 'ema', 'capability'].includes(url.searchParams.get('mode') ?? '') ? url.searchParams.get('mode') : 'mean') as 'mean' | 'ema' | 'capability';
        const table = await buildPicklistTable(event, { mode, extended: url.searchParams.get('extended') === '1' });
        return NextResponse.json({ event, headers: table.headers, rows: table.rows.slice(0, 8), teamCount: table.teamCount, unmapped: table.unmapped });
    } catch (e) {
        return authErrorResponse(e) ?? serverError(e, 'Could not build the preview.');
    }
}
