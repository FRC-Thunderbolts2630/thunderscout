import { NextResponse } from 'next/server';
import { authErrorResponse, requireCap } from '@/app/lib/auth/session';
import { isUniqueViolation, jsonError, parseBody, serverError } from '@/app/lib/api-helpers';
import { createScouter, listScouters, slugUsername } from '@/app/lib/db/scouters';
import { getSupabase } from '@/app/lib/supabase-server';
import { getActiveEventId } from '@/app/lib/db/settings';
import { canManageUser } from '@/app/lib/auth/permissions';
import { autoAssignActive } from '@/app/lib/assignments/auto-assign';
import { createScouterSchema } from './schema';

export const dynamic = 'force-dynamic';

export async function GET() {
    try {
        await requireCap('manageScouting');
        const [scouters, eventId] = await Promise.all([listScouters(), getActiveEventId()]);
        const counts = new Map<number, number>();
        if (eventId) {
            const { data } = await getSupabase().from('match_reports').select('scouter_id').eq('event_id', eventId).neq('status', 'void');
            for (const r of data ?? []) counts.set(r.scouter_id, (counts.get(r.scouter_id) ?? 0) + 1);
        }
        return NextResponse.json({ scouters: scouters.map(s => ({ ...s, reportCount: counts.get(s.id) ?? 0 })) });
    } catch (e) {
        return authErrorResponse(e) ?? serverError(e, 'Could not load users.');
    }
}

/** Create a user (no PIN yet: they choose it at first login). */
export async function POST(request: Request) {
    try {
        const actor = await requireCap('manageScouting');
        const { data, error } = await parseBody(request, createScouterSchema);
        if (error) return error;
        if (!canManageUser(actor.role, null, data.role)) return jsonError('Only an admin can create an admin.', 403, { reason: 'forbidden' });
        try {
            const scouter = await createScouter({ name: data.name, username: data.username ?? slugUsername(data.name), role: data.role, present: data.present });
            await autoAssignActive(`user ${scouter.username} added`);
            return NextResponse.json({ scouter }, { status: 201 });
        } catch (e) {
            if (isUniqueViolation(e as { code?: string })) return jsonError('That name or username is already taken.', 409, { reason: 'name_taken' });
            throw e;
        }
    } catch (e) {
        return authErrorResponse(e) ?? serverError(e, 'Could not add the user.');
    }
}
