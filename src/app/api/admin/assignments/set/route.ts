import { NextResponse } from 'next/server';
import { authErrorResponse, requireCap } from '@/app/lib/auth/session';
import { jsonError, parseBody, serverError } from '@/app/lib/api-helpers';
import { upsertAssignments } from '@/app/lib/db/assignments';
import { getSupabase } from '@/app/lib/supabase-server';
import { setSchema } from '../schema';

export const dynamic = 'force-dynamic';

/** Assign (or clear) one slot. A scouter already on another robot of the same match is refused. */
export async function POST(request: Request) {
    try {
        await requireCap('manageScouting');
        const { data, error } = await parseBody(request, setSchema);
        if (error) return error;
        if (data.scouterId !== null) {
            // One robot per scouter per match: never put someone on a second robot in the same match.
            const { data: other } = await getSupabase().from('scouting_assignments').select('station')
                .eq('match_id', data.matchId).eq('scouter_id', data.scouterId).neq('station', data.station).limit(1);
            if (other && other.length) return jsonError(`Already scouting this match (${other[0].station}).`, 400, { reason: 'already_in_match' });
        }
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
