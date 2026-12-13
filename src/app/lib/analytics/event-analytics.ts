import 'server-only';
import type { EventSummary, Match, MatchReport, PitReport } from '@/app/lib/types';
import type { ExternalStats, TeamAggregate } from '@/game/types';
import { gameForYear } from '@/game';
import { listMatches } from '@/app/lib/db/matches';
import { listMatchReports, listPitReports } from '@/app/lib/db/reports';
import { listExternal } from '@/app/lib/db/external';
import { listEventTeams } from '@/app/lib/db/events';
import { getSetting } from '@/app/lib/db/settings';
import { applyDemoClock } from '@/app/lib/bundle';
import { aggregateEvent, dedupeReports } from './aggregate';
import { getSupabase } from '@/app/lib/supabase-server';

export type EventAnalytics = {
    event: EventSummary;
    teams: { number: number; nickname: string | null }[];
    matches: Match[];
    aggregates: TeamAggregate[];
    external: Record<number, ExternalStats>;
    pits: Record<number, PitReport>;
    reportCount: number;
    includeFlagged: boolean;
    computedAt: string;
};

type Cached = { stamp: string; value: EventAnalytics; reports: MatchReport[] };
const cache = new Map<number, Cached>();

/** Cheap change stamp: report count + latest update + event row update. */
async function stampFor(eventId: number): Promise<string> {
    const sb = getSupabase();
    const [{ count }, latest, ev] = await Promise.all([
        sb.from('match_reports').select('id', { count: 'exact', head: true }).eq('event_id', eventId),
        sb.from('match_reports').select('updated_at').eq('event_id', eventId).order('updated_at', { ascending: false }).limit(1).maybeSingle(),
        sb.from('events').select('updated_at, demo_now_ordinal').eq('id', eventId).maybeSingle(),
    ]);
    return `${count ?? 0}|${latest.data?.updated_at ?? ''}|${ev.data?.updated_at ?? ''}|${ev.data?.demo_now_ordinal ?? ''}`;
}

/** Everything the analytics pages need for one event, memoised per process until the data changes. */
export async function eventAnalytics(event: EventSummary, opts: { force?: boolean } = {}): Promise<EventAnalytics & { reports: MatchReport[] }> {
    const stamp = await stampFor(event.id);
    const hit = cache.get(event.id);
    if (hit && hit.stamp === stamp && !opts.force) return { ...hit.value, reports: hit.reports };

    const game = gameForYear(event.year);
    const [matchesRaw, reportsRaw, external, pits, teams, includeFlagged] = await Promise.all([
        listMatches(event.id), listMatchReports(event.id, { excludeVoid: true }), listExternal(event.id), listPitReports(event.id), listEventTeams(event.id), getSetting<boolean>('include_flagged', false),
    ]);
    const matches = applyDemoClock(event, matchesRaw.filter(m => !m.isStale));
    // Demo clock: hide reports for matches "not yet played".
    const visibleKeys = new Set(matches.filter(m => !(event.isDemo && event.demoNowOrdinal !== null && m.ordinal > event.demoNowOrdinal)).map(m => m.key));
    const reports = event.isDemo && event.demoNowOrdinal !== null ? reportsRaw.filter(r => visibleKeys.has(r.matchKey)) : reportsRaw;
    const ordinalOf = new Map(matches.map(m => [m.key, m.ordinal]));
    const aggregates = [...aggregateEvent(dedupeReports(reports, k => ordinalOf.get(k), includeFlagged), game).values()];
    const value: EventAnalytics = {
        event,
        teams: teams.map(t => ({ number: t.number, nickname: t.nickname ?? t.name })),
        matches,
        aggregates,
        external: Object.fromEntries(external),
        pits: Object.fromEntries(pits.map(p => [p.teamNumber, p])),
        reportCount: reports.length,
        includeFlagged,
        computedAt: new Date().toISOString(),
    };
    cache.set(event.id, { stamp, value, reports });
    return { ...value, reports };
}
