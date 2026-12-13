import { NextResponse } from 'next/server';
import { authErrorResponse, requireCap } from '@/app/lib/auth/session';
import { intParam, jsonError, serverError } from '@/app/lib/api-helpers';
import { getActiveEvent, getEvent } from '@/app/lib/db/events';
import { listAssignments } from '@/app/lib/db/assignments';
import { listMatches } from '@/app/lib/db/matches';
import { listScouters } from '@/app/lib/db/scouters';
import { applyDemoClock } from '@/app/lib/bundle';
import { getSupabase } from '@/app/lib/supabase-server';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
    try {
        await requireCap('manageScouting');
        const p = new URL(request.url).searchParams.get('event') ?? 'active';
        const event = p === 'active' ? await getActiveEvent() : await getEvent(intParam(p) ?? 0);
        if (!event) return jsonError('No active event.', 404, { reason: 'no_event' });
        const [assignments, matches, scouters, counts] = await Promise.all([
            listAssignments(event.id), listMatches(event.id), listScouters(),
            getSupabase().from('match_reports').select('scouter_id, match_id').eq('event_id', event.id).neq('status', 'void'),
        ]);
        const scouted: Record<number, number> = {};
        const lockedMatchIds = new Set<number>();
        const hidden = new Set(event.isDemo && event.demoNowOrdinal !== null ? matches.filter(m => m.ordinal > event.demoNowOrdinal!).map(m => m.id) : []);
        for (const r of counts.data ?? []) {
            if (r.match_id && hidden.has(r.match_id)) continue;
            scouted[r.scouter_id] = (scouted[r.scouter_id] ?? 0) + 1; if (r.match_id) lockedMatchIds.add(r.match_id);
        }
        return NextResponse.json({ event, assignments, matches: applyDemoClock(event, matches.filter(m => !m.isStale)), scouters, scouted, lockedMatchIds: [...lockedMatchIds] });
    } catch (e) {
        return authErrorResponse(e) ?? serverError(e, 'Could not load assignments.');
    }
}
