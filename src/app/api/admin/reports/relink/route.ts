import { NextResponse } from 'next/server';
import { authErrorResponse, requireCap } from '@/app/lib/auth/session';
import { jsonError, serverError } from '@/app/lib/api-helpers';
import { relinkReports } from '@/app/lib/db/matches';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
    try {
        await requireCap('manageScouting');
        const eventId = Number(new URL(request.url).searchParams.get('event'));
        if (!eventId) return jsonError('event is required', 400);
        return NextResponse.json({ relinked: await relinkReports(eventId) });
    } catch (e) {
        return authErrorResponse(e) ?? serverError(e, 'Relink failed.');
    }
}
