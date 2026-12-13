import { NextResponse } from 'next/server';
import { authErrorResponse, requireAdmin } from '@/app/lib/auth/session';
import { isUniqueViolation, jsonError, parseBody, serverError } from '@/app/lib/api-helpers';
import { createScouter, listScouters } from '@/app/lib/db/scouters';
import { getSupabase } from '@/app/lib/supabase-server';
import { getActiveEventId } from '@/app/lib/db/settings';
import { createScouterSchema } from './schema';

export const dynamic = 'force-dynamic';

export async function GET() {
    try {
        await requireAdmin();
        const [scouters, eventId] = await Promise.all([listScouters(), getActiveEventId()]);
        // Reports per scouter in the active event (small query).
        const counts = new Map<number, number>();
        if (eventId) {
            const { data } = await getSupabase().from('match_reports').select('scouter_id').eq('event_id', eventId).neq('status', 'void');
            for (const r of data ?? []) counts.set(r.scouter_id, (counts.get(r.scouter_id) ?? 0) + 1);
        }
        return NextResponse.json({ scouters: scouters.map(s => ({ ...s, reportCount: counts.get(s.id) ?? 0 })) });
    } catch (e) {
        return authErrorResponse(e) ?? serverError(e, 'Could not load scouters.');
    }
}

export async function POST(request: Request) {
    try {
        await requireAdmin();
        const { data, error } = await parseBody(request, createScouterSchema);
        if (error) return error;
        try {
            const scouter = await createScouter(data.name, { isAdmin: data.isAdmin });
            return NextResponse.json({ scouter }, { status: 201 });
        } catch (e) {
            if (isUniqueViolation(e as { code?: string })) return jsonError('A scouter with that name already exists.', 409, { reason: 'name_taken' });
            throw e;
        }
    } catch (e) {
        return authErrorResponse(e) ?? serverError(e, 'Could not add the scouter.');
    }
}
