import { NextResponse } from 'next/server';
import { authErrorResponse, requireAdmin } from '@/app/lib/auth/session';
import { jsonError, parseBody, serverError } from '@/app/lib/api-helpers';
import { getEvent } from '@/app/lib/db/events';
import { listMatches } from '@/app/lib/db/matches';
import { listScouters } from '@/app/lib/db/scouters';
import { deleteAssignments, upsertAssignments } from '@/app/lib/db/assignments';
import { generateAssignments } from '@/app/lib/assignments/generate';
import { getSupabase } from '@/app/lib/supabase-server';
import { generateSchema } from '../schema';

export const dynamic = 'force-dynamic';

/** Non-destructive generation: matches that already have reports are never reassigned. */
export async function POST(request: Request) {
    try {
        await requireAdmin();
        const { data, error } = await parseBody(request, generateSchema);
        if (error) return error;
        const event = await getEvent(data.eventId);
        if (!event) return jsonError('Event not found.', 404);
        const [matches, scouters, reports] = await Promise.all([
            listMatches(event.id), listScouters({ activeOnly: true }),
            getSupabase().from('match_reports').select('scouter_id, match_id').eq('event_id', event.id).neq('status', 'void'),
        ]);
        const pool = (data.scouterIds ?? scouters.filter(s => s.present).map(s => s.id)).filter(id => scouters.some(s => s.id === id));
        if (pool.length === 0) return jsonError('No present scouters to assign. Mark scouters present first.', 400, { reason: 'no_scouters' });
        const scoutedCounts = new Map<number, number>();
        const locked = new Set<number>();
        const hidden = new Set(event.isDemo && event.demoNowOrdinal !== null ? matches.filter(m => m.ordinal > event.demoNowOrdinal!).map(m => m.id) : []);
        for (const r of reports.data ?? []) {
            if (r.match_id && hidden.has(r.match_id)) continue; // demo: "future" simulated reports don't count
            scoutedCounts.set(r.scouter_id, (scoutedCounts.get(r.scouter_id) ?? 0) + 1); if (r.match_id) locked.add(r.match_id);
        }
        const result = generateAssignments(matches, { ...data, scouterIds: pool, scoutedCounts, lockedMatchIds: locked });
        const targetMatchIds = [...new Set(result.assignments.map(a => a.matchId))];
        await deleteAssignments(event.id, targetMatchIds);
        const n = await upsertAssignments(event.id, result.assignments);
        return NextResponse.json({ assigned: n, matches: targetMatchIds.length, stoppedAtBreak: result.stoppedAtBreak, lastOrdinal: result.lastOrdinal, scouters: pool.length });
    } catch (e) {
        return authErrorResponse(e) ?? serverError(e, 'Could not generate assignments.');
    }
}
