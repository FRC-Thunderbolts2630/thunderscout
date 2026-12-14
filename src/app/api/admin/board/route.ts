import { NextResponse } from 'next/server';
import { authErrorResponse, requireCap } from '@/app/lib/auth/session';
import { jsonError, serverError } from '@/app/lib/api-helpers';
import { getActiveEvent } from '@/app/lib/db/events';
import { listMatches } from '@/app/lib/db/matches';
import { listAssignments } from '@/app/lib/db/assignments';
import { listMatchReports } from '@/app/lib/db/reports';
import { listScouters } from '@/app/lib/db/scouters';
import { computeCoverage } from '@/app/lib/analytics/coverage';
import { shiftPlan, timeOf } from '@/app/lib/shift-plan';
import { applyDemoClock } from '@/app/lib/bundle';
import { isPlayed } from '@/app/lib/schedule';
import { matchLabel } from '@/app/lib/types';
import { scoutsMatches } from '@/app/lib/auth/permissions';
import { listExcluded } from '@/app/lib/db/roster';
import { listDaysOff } from '@/app/lib/db/availability';
import { lastAssignChange } from '@/app/lib/db/sync-log';
import { dayKey } from '@/app/lib/assignments/generate';

export const dynamic = 'force-dynamic';

/** Live scouting board for leads: who is scouting, who is on a break and for how long, what is missing. */
export async function GET() {
    try {
        await requireCap('manageScouting');
        const event = await getActiveEvent();
        if (!event) return jsonError('No active event.', 404, { reason: 'no_event' });
        const [raw, assignments, reportsAll, scouters, excluded, daysOff, lastChange] = await Promise.all([
            listMatches(event.id), listAssignments(event.id), listMatchReports(event.id, { excludeVoid: true }), listScouters(),
            listExcluded(event.id), listDaysOff(event.id), lastAssignChange(event.id),
        ]);
        const today = dayKey(new Date().toISOString(), event.timezone) ?? '';
        // Scouting today: not taken off the event and not off today.
        const scoutingToday = (id: number) => !excluded.has(id) && !daysOff.get(id)?.has(today);
        const matches = applyDemoClock(event, raw.filter(m => !m.isStale));
        const visible = new Set(matches.filter(m => !(event.isDemo && event.demoNowOrdinal !== null && m.ordinal > event.demoNowOrdinal)).map(m => m.key));
        const reports = reportsAll.filter(r => visible.has(r.matchKey));
        const names = new Map(scouters.map(s => [s.id, s.name]));
        const coverage = computeCoverage(matches, assignments, reports, names);
        const per = new Map(coverage.scouters.map(s => [s.scouterId, s]));
        const assigned = new Set(assignments.map(a => a.scouterId));
        const rows = scouters.filter(s => assigned.has(s.id) || (s.active && scoutingToday(s.id) && scoutsMatches(s.role))).map(s => {
            const plan = shiftPlan({ matches, assignments }, s.id);
            const st = plan.status;
            const slot = st.kind === 'now' || st.kind === 'soon' || st.kind === 'break' ? st.slot : null;
            return {
                scouterId: s.id, name: s.name, role: s.role, present: scoutingToday(s.id),
                status: st.kind, matchesAway: st.kind === 'soon' || st.kind === 'break' ? st.matchesAway : 0,
                minutesAway: st.kind === 'soon' || st.kind === 'break' ? st.minutesAway : null,
                next: slot ? { label: matchLabel(slot.match), station: slot.station, team: slot.team, at: timeOf(slot.match) } : null,
                upcoming: plan.upcoming, done: per.get(s.id)?.done ?? 0, covered: per.get(s.id)?.covered ?? 0, missed: per.get(s.id)?.missed ?? 0,
            };
        });
        const current = matches.find(m => !isPlayed(m));
        const missing = coverage.rows.flatMap(r => r.slots.filter(s => s.status === 'missing').map(s => ({ match: matchLabel(r.match), matchKey: r.match.key, station: s.station, team: s.team, assigned: s.assigned?.name ?? null }))).slice(-12).reverse();
        return NextResponse.json({
            event, current: current ? matchLabel(current) : null,
            totals: { ...coverage.totals, slotsPlayed: coverage.totals.played * 6, present: scouters.filter(s => s.active && scoutingToday(s.id) && scoutsMatches(s.role)).length },
            rows, missing, today, created: !!event.assignmentsCreatedAt, lastChange,
        });
    } catch (e) {
        return authErrorResponse(e) ?? serverError(e, 'Could not load the scouting board.');
    }
}
