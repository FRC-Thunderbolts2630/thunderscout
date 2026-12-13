import { NextResponse } from 'next/server';
import { authErrorResponse, requireCap } from '@/app/lib/auth/session';
import { parseBody, serverError } from '@/app/lib/api-helpers';
import { syncEvent } from '@/app/lib/integrations/sync';
import { syncSchema } from '../events/schema';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function POST(request: Request) {
    try {
        await requireCap('manageEvent');
        const { data, error } = await parseBody(request, syncSchema);
        if (error) return error;
        const results = await syncEvent(data.eventId, data.parts);
        return NextResponse.json({ results });
    } catch (e) {
        return authErrorResponse(e) ?? serverError(e, 'Sync failed.');
    }
}
