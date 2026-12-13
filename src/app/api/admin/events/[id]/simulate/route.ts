import { NextResponse } from 'next/server';
import { authErrorResponse, requireCap } from '@/app/lib/auth/session';
import { jsonError, serverError } from '@/app/lib/api-helpers';
import { getEvent } from '@/app/lib/db/events';
import { simulateEvent } from '@/app/lib/demo/simulate';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/** (Re)generate simulated scouting data for a demo or manual event. Refused for real events. */
export async function POST(_r: Request, { params }: { params: Promise<{ id: string }> }) {
    try {
        await requireCap('manageEvent');
        const id = Number((await params).id);
        const event = await getEvent(id);
        if (!event) return jsonError('Event not found.', 404);
        if (!event.isDemo && event.source !== 'manual') return jsonError('Simulation is only allowed on demo or manual events.', 400, { reason: 'not_demo' });
        const result = await simulateEvent(event);
        return NextResponse.json(result);
    } catch (e) {
        return authErrorResponse(e) ?? serverError(e, 'Simulation failed.');
    }
}
