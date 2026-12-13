import { NextResponse } from 'next/server';
import { authErrorResponse, requireCap } from '@/app/lib/auth/session';
import { parseBody, serverError } from '@/app/lib/api-helpers';
import { upsertAssignments } from '@/app/lib/db/assignments';
import { getSupabase } from '@/app/lib/supabase-server';
import { setSchema } from '../schema';

export const dynamic = 'force-dynamic';

/** Assign (or clear) one slot. */
export async function POST(request: Request) {
    try {
        await requireCap('manageScouting');
        const { data, error } = await parseBody(request, setSchema);
        if (error) return error;
        if (data.scouterId === null) {
            await getSupabase().from('scouting_assignments').delete().eq('match_id', data.matchId).eq('station', data.station);
        } else {
            await upsertAssignments(data.eventId, [{ matchId: data.matchId, station: data.station, scouterId: data.scouterId, locked: data.locked ?? true }]);
        }
        return NextResponse.json({ ok: true });
    } catch (e) {
        return authErrorResponse(e) ?? serverError(e, 'Could not update the assignment.');
    }
}
