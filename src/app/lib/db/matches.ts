import 'server-only';
import { getSupabase } from '@/app/lib/supabase-server';
import type { Alliance, CompLevel, Match } from '@/app/lib/types';
import { must, rowToMatch } from './rows';

const COLS = 'id, event_id, key, comp_level, set_number, match_number, ordinal, scheduled_time, predicted_time, actual_time, red_teams, blue_teams, red_score, blue_score, winning_alliance, score_breakdown, videos, is_stale';

export async function listMatches(eventId: number): Promise<Match[]> {
    const rows = must(await getSupabase().from('matches').select(COLS).eq('event_id', eventId).order('ordinal'), 'matches');
    return (rows ?? []).map(rowToMatch);
}

export async function getMatchByKey(key: string): Promise<Match | null> {
    const r = must(await getSupabase().from('matches').select(COLS).eq('key', key).maybeSingle(), 'match');
    return r ? rowToMatch(r) : null;
}

export type MatchUpsert = {
    key: string; compLevel: CompLevel; setNumber: number; matchNumber: number;
    scheduledTime?: string | null; predictedTime?: string | null; actualTime?: string | null;
    redTeams: number[]; blueTeams: number[];
    redScore?: number | null; blueScore?: number | null; winningAlliance?: Alliance | '' | null;
    scoreBreakdown?: Record<string, unknown> | null; videos?: { type: string; key: string }[] | null;
    tbaUpdatedAt?: string | null;
};

const LEVEL_ORDER: Record<CompLevel, number> = { qm: 0, ef: 1, qf: 2, sf: 3, f: 4 };

/** Play order: quals by number, then playoffs by level, set, match. */
export function computeOrdinals<T extends { compLevel: CompLevel; setNumber: number; matchNumber: number; scheduledTime?: string | null }>(ms: T[]): (T & { ordinal: number })[] {
    const sorted = [...ms].sort((a, b) =>
        LEVEL_ORDER[a.compLevel] - LEVEL_ORDER[b.compLevel]
        || (a.compLevel === 'qm' ? a.matchNumber - b.matchNumber : (a.setNumber - b.setNumber || a.matchNumber - b.matchNumber))
    );
    return sorted.map((m, i) => ({ ...m, ordinal: i + 1 }));
}

/** Upsert the schedule. Never deletes: matches missing from `ms` are marked stale. */
export async function upsertMatches(eventId: number, ms: MatchUpsert[]): Promise<{ upserted: number; stale: number }> {
    const sb = getSupabase();
    const withOrdinals = computeOrdinals(ms);
    const rows = withOrdinals.map(m => ({
        event_id: eventId, key: m.key, comp_level: m.compLevel, set_number: m.setNumber, match_number: m.matchNumber, ordinal: m.ordinal,
        scheduled_time: m.scheduledTime ?? null, predicted_time: m.predictedTime ?? null, actual_time: m.actualTime ?? null,
        red_teams: m.redTeams, blue_teams: m.blueTeams, red_score: m.redScore ?? null, blue_score: m.blueScore ?? null,
        winning_alliance: m.winningAlliance ?? null, score_breakdown: m.scoreBreakdown ?? null, videos: m.videos ?? null,
        is_stale: false, tba_updated_at: m.tbaUpdatedAt ?? null, updated_at: new Date().toISOString(),
    }));
    for (let i = 0; i < rows.length; i += 200) {
        must(await sb.from('matches').upsert(rows.slice(i, i + 200), { onConflict: 'key' }), 'upsert matches');
    }
    const keys = rows.map(r => r.key);
    let stale = 0;
    if (keys.length) {
        const res = must(await sb.from('matches').update({ is_stale: true }).eq('event_id', eventId).not('key', 'in', `(${keys.map(k => `"${k}"`).join(',')})`).select('id'), 'mark stale');
        stale = res?.length ?? 0;
    }
    return { upserted: rows.length, stale };
}

export async function deleteMatches(eventId: number): Promise<void> {
    must(await getSupabase().from('matches').delete().eq('event_id', eventId), 'delete matches');
}

/** Attach reports saved before the schedule existed (match_id null) to their match rows. */
export async function relinkReports(eventId: number): Promise<number> {
    const sb = getSupabase();
    const orphans = must(await sb.from('match_reports').select('id, match_key').eq('event_id', eventId).is('match_id', null), 'orphans');
    if (!orphans?.length) return 0;
    const keys = [...new Set(orphans.map(o => o.match_key))];
    const matches = must(await sb.from('matches').select('id, key').in('key', keys), 'matches for relink');
    const byKey = new Map((matches ?? []).map(m => [m.key, m.id]));
    let n = 0;
    for (const o of orphans) {
        const id = byKey.get(o.match_key);
        if (!id) continue;
        must(await sb.from('match_reports').update({ match_id: id }).eq('id', o.id), 'relink');
        n++;
    }
    return n;
}

/** Write (simulated or manual) results for one match. */
export async function setMatchResult(matchId: number, r: { redScore: number; blueScore: number; scoreBreakdown: Record<string, unknown>; actualTime?: string | null }): Promise<void> {
    must(await getSupabase().from('matches').update({
        red_score: r.redScore, blue_score: r.blueScore,
        winning_alliance: r.redScore > r.blueScore ? 'red' : r.blueScore > r.redScore ? 'blue' : '',
        score_breakdown: r.scoreBreakdown, actual_time: r.actualTime ?? null, updated_at: new Date().toISOString(),
    }).eq('id', matchId), 'set match result');
}

/** Shift every match time of an event by `deltaMs` (demo events: make the simulated clock line up with "now"). */
export async function shiftMatchTimes(eventId: number, deltaMs: number): Promise<number> {
    const rows = must(await getSupabase().from('matches').select('id, scheduled_time, predicted_time, actual_time').eq('event_id', eventId), 'matches for shift');
    const shift = (t: string | null) => (t ? new Date(new Date(t).getTime() + deltaMs).toISOString() : null);
    let n = 0;
    for (const r of rows ?? []) {
        must(await getSupabase().from('matches').update({ scheduled_time: shift(r.scheduled_time), predicted_time: shift(r.predicted_time), actual_time: shift(r.actual_time) }).eq('id', r.id), 'shift match time');
        n++;
    }
    return n;
}
