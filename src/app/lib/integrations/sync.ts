import 'server-only';
import type { EventSummary } from '@/app/lib/types';
import { getEvent, updateEvent, upsertTeams, setEventTeams } from '@/app/lib/db/events';
import { upsertMatches, relinkReports, type MatchUpsert } from '@/app/lib/db/matches';
import { upsertExternal } from '@/app/lib/db/external';
import { logSync } from '@/app/lib/db/sync-log';
import * as tba from './tba';
import * as statbotics from './statbotics';
import * as match13 from './match13';
import { autoAssign } from '@/app/lib/assignments/auto-assign';

export type SyncPart = 'event' | 'teams' | 'matches' | 'rankings' | 'oprs' | 'coprs' | 'statbotics' | 'match13';
export const ALL_PARTS: SyncPart[] = ['event', 'teams', 'matches', 'rankings', 'oprs', 'coprs', 'statbotics', 'match13'];
export const RESULT_PARTS: SyncPart[] = ['matches', 'rankings', 'oprs', 'coprs', 'statbotics', 'match13'];

export type SyncResult = { part: SyncPart; status: 'ok' | 'error' | 'skipped'; rows?: number; message?: string };

/** The TBA key to read from: a demo event reads its source event. */
export const sourceKeyOf = (e: EventSummary) => (e.isDemo && e.sourceEventKey ? e.sourceEventKey : e.key);

export function tbaMatchToUpsert(m: tba.TbaMatch): MatchUpsert {
    return {
        key: m.key,
        compLevel: m.comp_level,
        setNumber: m.set_number,
        matchNumber: m.match_number,
        scheduledTime: tba.epochToIso(m.time),
        predictedTime: tba.epochToIso(m.predicted_time),
        actualTime: tba.epochToIso(m.actual_time),
        redTeams: m.alliances.red.team_keys.map(tba.teamNumberOf),
        blueTeams: m.alliances.blue.team_keys.map(tba.teamNumberOf),
        redScore: m.alliances.red.score >= 0 ? m.alliances.red.score : null,
        blueScore: m.alliances.blue.score >= 0 ? m.alliances.blue.score : null,
        winningAlliance: m.winning_alliance ?? null,
        scoreBreakdown: m.score_breakdown ?? null,
        videos: m.videos ?? null,
        tbaUpdatedAt: tba.epochToIso(m.post_result_time),
    };
}

/** Match keys for a demo event are re-homed under the demo key so they stay unique per event. */
const rehomeKey = (e: EventSummary, key: string) => (e.isDemo ? key.replace(sourceKeyOf(e), e.key) : key);

export async function syncEvent(eventId: number, parts: SyncPart[]): Promise<SyncResult[]> {
    const event = await getEvent(eventId);
    if (!event) throw new Error('Event not found');
    if (event.source === 'manual' && !event.isDemo) return parts.map(part => ({ part, status: 'skipped', message: 'Manual event: nothing to sync' }));
    const key = sourceKeyOf(event);
    const results: SyncResult[] = [];
    let touchedTba = false, touchedStatbotics = false, touchedMatch13 = false;

    for (const part of parts) {
        const startedAt = new Date().toISOString();
        try {
            let rows = 0;
            switch (part) {
                case 'event': {
                    const e = await tba.getEvent(key);
                    await updateEvent(eventId, { name: event.isDemo ? event.name : e.name, startDate: e.start_date, endDate: e.end_date, timezone: e.timezone });
                    rows = 1; touchedTba = true;
                    break;
                }
                case 'teams': {
                    const teams = await tba.getEventTeams(key);
                    await upsertTeams(teams.map(t => ({ number: t.team_number, name: t.name, nickname: t.nickname, city: t.city, country: t.country })));
                    await setEventTeams(eventId, teams.map(t => t.team_number));
                    rows = teams.length; touchedTba = true;
                    break;
                }
                case 'matches': {
                    const ms = await tba.getEventMatches(key);
                    const ups = ms.map(m => ({ ...tbaMatchToUpsert(m), key: rehomeKey(event, m.key) }));
                    const r = await upsertMatches(eventId, ups);
                    await relinkReports(eventId);
                    rows = r.upserted; touchedTba = true;
                    if (r.stale) results.push({ part, status: 'ok', rows: r.stale, message: `${r.stale} match(es) no longer on the schedule, kept as stale` });
                    break;
                }
                case 'rankings': {
                    const r = await tba.getEventRankings(key);
                    const byTeam: Record<number, Record<string, unknown>> = {};
                    for (const row of r?.rankings ?? []) {
                        byTeam[tba.teamNumberOf(row.team_key)] = {
                            rank: row.rank, matches_played: row.matches_played, qual_average: row.qual_average, record: row.record,
                            sort_orders: Object.fromEntries((r!.sort_order_info ?? []).map((s, i) => [s.name, row.sort_orders?.[i]])),
                        };
                    }
                    rows = await upsertExternal(eventId, 'tba_rankings', byTeam); touchedTba = true;
                    break;
                }
                case 'oprs': {
                    const o = await tba.getEventOprs(key);
                    const byTeam: Record<number, Record<string, unknown>> = {};
                    for (const [tk, opr] of Object.entries(o?.oprs ?? {})) {
                        byTeam[tba.teamNumberOf(tk)] = { opr, dpr: o?.dprs?.[tk] ?? null, ccwm: o?.ccwms?.[tk] ?? null };
                    }
                    rows = await upsertExternal(eventId, 'tba_oprs', byTeam); touchedTba = true;
                    break;
                }
                case 'coprs': {
                    const c = await tba.getEventCoprs(key);
                    const byTeam: Record<number, Record<string, unknown>> = {};
                    for (const [component, values] of Object.entries(c ?? {})) {
                        for (const [tk, v] of Object.entries(values)) (byTeam[tba.teamNumberOf(tk)] ??= {})[component] = v;
                    }
                    rows = await upsertExternal(eventId, 'tba_coprs', byTeam); touchedTba = true;
                    break;
                }
                case 'statbotics': {
                    const tes = await statbotics.getTeamEvents(key);
                    const byTeam: Record<number, Record<string, unknown>> = {};
                    for (const te of tes) byTeam[te.team] = statbotics.normaliseStatbotics(te);
                    rows = await upsertExternal(eventId, 'statbotics', byTeam); touchedStatbotics = true;
                    break;
                }
                case 'match13': {
                    rows = await upsertExternal(eventId, 'match13', await match13.getEventTeamStats(key)); touchedMatch13 = true;
                    break;
                }
            }
            results.push({ part, status: 'ok', rows });
            await logSync({ kind: `sync_${part}`, eventId, status: 'ok', rows, startedAt });
        } catch (e) {
            const message = e instanceof Error ? e.message : String(e);
            results.push({ part, status: 'error', message });
            await logSync({ kind: `sync_${part}`, eventId, status: 'error', message, startedAt });
        }
    }
    if (parts.includes('matches')) { try { await autoAssign(eventId, 'schedule synced'); } catch (e) { console.error('auto-assign after sync failed', e); } }
    const now = new Date().toISOString();
    if (touchedTba) await updateEvent(eventId, { tbaSyncedAt: now });
    if (touchedStatbotics) await updateEvent(eventId, { statboticsSyncedAt: now });
    if (touchedMatch13) await updateEvent(eventId, { match13SyncedAt: now });
    return results;
}
