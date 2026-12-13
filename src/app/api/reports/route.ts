import { NextResponse } from 'next/server';
import { authErrorResponse, requireSession } from '@/app/lib/auth/session';
import { intParam, jsonError, serverError } from '@/app/lib/api-helpers';
import { can } from '@/app/lib/auth/permissions';
import { listMatchReports } from '@/app/lib/db/reports';
import type { ReportStatus } from '@/app/lib/types';

export const dynamic = 'force-dynamic';

/** `?event=<id>&team=&scouter=&status=&match=` */
export async function GET(request: Request) {
    try {
        const session = await requireSession();
        const url = new URL(request.url);
        const eventId = intParam(url.searchParams.get('event'));
        if (!eventId) return jsonError('event is required', 400);
        const status = url.searchParams.get('status') as ReportStatus | null;
        const reports = await listMatchReports(eventId, {
            team: intParam(url.searchParams.get('team')),
            scouterId: can(session.role, 'manageScouting') ? intParam(url.searchParams.get('scouter')) : session.scouterId,
            matchKey: url.searchParams.get('match') ?? undefined,
            status: status ?? undefined,
            excludeVoid: !status,
        });
        return NextResponse.json({ reports });
    } catch (e) {
        return authErrorResponse(e) ?? serverError(e, 'Could not load reports.');
    }
}
