import { NextResponse } from 'next/server';
import { authErrorResponse, requireCap } from '@/app/lib/auth/session';
import { jsonError, parseBody, serverError } from '@/app/lib/api-helpers';
import { getSupabase } from '@/app/lib/supabase-server';
import { updateAssignment } from '@/app/lib/db/assignments';
import { swapSchema } from '../schema';

export const dynamic = 'force-dynamic';

/** Swap the scouters of two assignment rows. */
export async function POST(request: Request) {
    try {
        await requireCap('manageScouting');
        const { data, error } = await parseBody(request, swapSchema);
        if (error) return error;
        const { data: rows } = await getSupabase().from('scouting_assignments').select('id, scouter_id').in('id', [data.aId, data.bId]);
        const a = rows?.find(r => r.id === data.aId), b = rows?.find(r => r.id === data.bId);
        if (!a || !b) return jsonError('Assignment not found.', 404);
        await updateAssignment(a.id, b.scouter_id);
        await updateAssignment(b.id, a.scouter_id);
        return NextResponse.json({ ok: true });
    } catch (e) {
        return authErrorResponse(e) ?? serverError(e, 'Could not swap.');
    }
}
