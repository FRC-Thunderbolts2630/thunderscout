import 'server-only';
import type { EventBundle, EventSummary, Match, Session } from '@/app/lib/types';
import { listEventTeams } from '@/app/lib/db/events';
import { listMatches } from '@/app/lib/db/matches';
import { listAssignments } from '@/app/lib/db/assignments';
import { listScouters } from '@/app/lib/db/scouters';
import { listReportIdsForScouter, listPitReports } from '@/app/lib/db/reports';

/** Demo events hide results past the simulated clock. */
export function applyDemoClock(event: EventSummary, matches: Match[]): Match[] {
    if (!event.isDemo || event.demoNowOrdinal === null) return matches;
    const now = event.demoNowOrdinal;
    return matches.map(m => (m.ordinal <= now ? m : { ...m, redScore: null, blueScore: null, winningAlliance: null, scoreBreakdown: null, actualTime: null }));
}

/** Everything a phone needs to scout the event offline. */
export async function buildBundle(event: EventSummary, session: Session): Promise<EventBundle> {
    const [teams, matches, assignments, scouters, syncedReportIds, pits] = await Promise.all([
        listEventTeams(event.id),
        listMatches(event.id),
        listAssignments(event.id),
        listScouters({ activeOnly: true }),
        listReportIdsForScouter(event.id, session.scouterId),
        listPitReports(event.id),
    ]);
    return {
        event,
        ourTeam: session.ourTeam,
        teams,
        matches: applyDemoClock(event, matches.filter(m => !m.isStale)),
        assignments,
        scouters: scouters.map(s => ({ id: s.id, name: s.name })),
        syncedReportIds,
        pitDone: pits.map(p => p.teamNumber),
        fetchedAt: new Date().toISOString(),
    };
}
