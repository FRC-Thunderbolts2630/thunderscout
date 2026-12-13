import { authErrorResponse, requireCap } from '@/app/lib/auth/session';
import { intParam, jsonError, serverError } from '@/app/lib/api-helpers';
import { getActiveEvent, getEvent } from '@/app/lib/db/events';
import { buildPicklistTable, toCsv, toTsv } from '@/app/lib/export/picklist-csv';

export const dynamic = 'force-dynamic';

/** `?event=<id|active>&mode=mean|ema|capability&extended=1&format=csv|tsv&includeDemo=1` */
export async function GET(request: Request) {
    try {
        await requireCap('strategy');
        const url = new URL(request.url);
        const p = url.searchParams.get('event') ?? 'active';
        const event = p === 'active' ? await getActiveEvent() : await getEvent(intParam(p) ?? 0);
        if (!event) return jsonError('No active event.', 404, { reason: 'no_event' });
        if (event.isDemo && url.searchParams.get('includeDemo') !== '1') return jsonError('This is a demo event. Add includeDemo=1 to export simulated data.', 400, { reason: 'demo' });
        const mode = (['mean', 'ema', 'capability'].includes(url.searchParams.get('mode') ?? '') ? url.searchParams.get('mode') : 'mean') as 'mean' | 'ema' | 'capability';
        const table = await buildPicklistTable(event, { mode, extended: url.searchParams.get('extended') === '1' });
        const tsv = url.searchParams.get('format') === 'tsv';
        const body = tsv ? toTsv(table) : toCsv(table);
        const name = `${event.key}-picklist-${mode}.${tsv ? 'tsv' : 'csv'}`;
        return new Response(body, { headers: { 'Content-Type': tsv ? 'text/tab-separated-values; charset=utf-8' : 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="${name}"`, 'X-Unmapped-Keys': table.unmapped.join(',') } });
    } catch (e) {
        return authErrorResponse(e) ?? serverError(e, 'Could not export.');
    }
}
