import { NextResponse } from 'next/server';
import { jsonError, parseBody, serverError } from '@/app/lib/api-helpers';
import { QA_EVENT_COOKIE, isQaEvent, qaOverrideAllowed } from '@/app/lib/qa-event';
import { qaEventSchema } from './schema';

export const dynamic = 'force-dynamic';

/**
 * Test-only: make a __qa__ event the active event for this browser / request context only
 * (see lib/qa-event.ts). Not available in production (unless QA_MODE=1). No session needed, so a
 * test can set it before signing in (sign-in lands on a page that loads the event at once); it only
 * ever accepts __qa__ events and only changes what this browser sees.
 */
export async function POST(request: Request) {
    try {
        if (!qaOverrideAllowed()) return jsonError('Not available.', 404);
        const { data, error } = await parseBody(request, qaEventSchema);
        if (error) return error;
        if (!(await isQaEvent(data.eventId))) return jsonError('Only test events can be used here.', 400, { reason: 'not_qa_event' });
        const res = NextResponse.json({ ok: true, eventId: data.eventId });
        res.cookies.set(QA_EVENT_COOKIE, String(data.eventId), { httpOnly: true, sameSite: 'lax', path: '/', maxAge: 60 * 60 * 6 });
        return res;
    } catch (e) {
        return serverError(e, 'Could not set the test event.');
    }
}

export async function DELETE() {
    const res = NextResponse.json({ ok: true });
    res.cookies.delete(QA_EVENT_COOKIE);
    return res;
}
