import 'server-only';
import type { Alliance, CompLevel } from '@/app/lib/types';

/*
 * The Blue Alliance v3 client (server-only). Read key from TBA_API_KEY.
 * https://www.thebluealliance.com/apidocs/v3
 */
const BASE = 'https://www.thebluealliance.com/api/v3';

export class TbaError extends Error {
    constructor(message: string, public status: number) { super(message); }
}

export const tbaConfigured = () => Boolean(process.env.TBA_API_KEY);

async function tba<T>(path: string): Promise<T> {
    const key = process.env.TBA_API_KEY;
    if (!key) throw new TbaError('TBA_API_KEY is not configured.', 500);
    const res = await fetch(`${BASE}${path}`, { headers: { 'X-TBA-Auth-Key': key, Accept: 'application/json' }, cache: 'no-store' });
    if (res.status === 404) throw new TbaError(`Not found on The Blue Alliance: ${path}`, 404);
    if (res.status === 401) throw new TbaError('The Blue Alliance rejected the API key.', 401);
    if (!res.ok) throw new TbaError(`The Blue Alliance returned ${res.status} for ${path}`, res.status);
    return res.json() as Promise<T>;
}

export type TbaEvent = {
    key: string; name: string; event_code: string; event_type: number; year: number;
    start_date: string; end_date: string; timezone: string | null; city: string | null; state_prov: string | null; country: string | null;
    district?: { abbreviation: string; display_name: string } | null; week?: number | null;
};

export type TbaTeamSimple = { key: string; team_number: number; nickname: string | null; name: string | null; city: string | null; state_prov: string | null; country: string | null };

export type TbaMatch = {
    key: string; comp_level: CompLevel; set_number: number; match_number: number; event_key: string;
    alliances: { red: TbaAllianceResult; blue: TbaAllianceResult };
    winning_alliance: Alliance | '';
    time: number | null; actual_time: number | null; predicted_time: number | null; post_result_time: number | null;
    score_breakdown: { red: Record<string, unknown>; blue: Record<string, unknown> } | null;
    videos: { type: string; key: string }[];
};
export type TbaAllianceResult = { score: number; team_keys: string[]; surrogate_team_keys: string[]; dq_team_keys: string[] };

export type TbaRankings = {
    rankings: { rank: number; team_key: string; matches_played: number; qual_average: number | null; record: { wins: number; losses: number; ties: number } | null; sort_orders: number[]; extra_stats: number[] }[];
    sort_order_info: { name: string; precision: number }[];
    extra_stats_info: { name: string; precision: number }[];
};

export type TbaOprs = { oprs: Record<string, number>; dprs: Record<string, number>; ccwms: Record<string, number> };
export type TbaCoprs = Record<string, Record<string, number>>;

export const teamNumberOf = (teamKey: string) => Number(teamKey.replace(/^frc/, ''));
export const epochToIso = (s: number | null | undefined) => (s ? new Date(s * 1000).toISOString() : null);

export const getEvent = (key: string) => tba<TbaEvent>(`/event/${encodeURIComponent(key)}`);
export const getEventTeams = (key: string) => tba<TbaTeamSimple[]>(`/event/${encodeURIComponent(key)}/teams/simple`);
export const getEventMatches = (key: string) => tba<TbaMatch[]>(`/event/${encodeURIComponent(key)}/matches`);
export const getEventRankings = (key: string) => tba<TbaRankings | null>(`/event/${encodeURIComponent(key)}/rankings`);
export const getEventOprs = (key: string) => tba<TbaOprs | null>(`/event/${encodeURIComponent(key)}/oprs`);
export const getEventCoprs = (key: string) => tba<TbaCoprs | null>(`/event/${encodeURIComponent(key)}/coprs`);
export const getTeamEvents = (team: number, year: number) => tba<TbaEvent[]>(`/team/frc${team}/events/${year}/simple`);
