import { NextResponse } from 'next/server';
import { getActiveEvent } from '@/app/lib/db/events';
import { syncEvent, RESULT_PARTS } from '@/app/lib/integrations/sync';
import { jsonError } from '@/app/lib/api-helpers';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/**
 * Refresh results for the active event while it is running. Called every 10 minutes by Supabase
 * (pg_cron + pg_net, see supabase/migrations/20261218000000_cron_sync.sql) with the CRON_SECRET bearer token.
 */
export async function GET(request: Request) {
    const secret = process.env.CRON_SECRET;
    const auth = request.headers.get('authorization');
    if (!secret || auth !== `Bearer ${secret}`) return jsonError('Unauthorized', 401);
    const event = await getActiveEvent();
    if (!event) return NextResponse.json({ skipped: 'no active event' });
    if (event.isDemo || event.source === 'manual') return NextResponse.json({ skipped: 'demo or manual event' });
    const today = new Date().toISOString().slice(0, 10);
    if (event.startDate && event.endDate) {
        const start = new Date(event.startDate); start.setDate(start.getDate() - 1);
        const end = new Date(event.endDate); end.setDate(end.getDate() + 1);
        if (today < start.toISOString().slice(0, 10) || today > end.toISOString().slice(0, 10)) return NextResponse.json({ skipped: 'outside event window' });
    }
    const results = await syncEvent(event.id, RESULT_PARTS);
    return NextResponse.json({ results });
}
