import type { Assignment, EventBundle, Match, Station } from '@/app/lib/types';
import { STATIONS, teamAtStation } from '@/app/lib/types';

export const isPlayed = (m: Match) => m.redScore !== null && m.blueScore !== null;

/** Matches a team plays in, in play order. */
export const matchesOfTeam = (matches: Match[], team: number) => matches.filter(m => m.redTeams.includes(team) || m.blueTeams.includes(team));

export const stationOfTeam = (m: Match, team: number): Station | undefined => STATIONS.find(s => teamAtStation(m, s) === team);

export type NextSlot = { match: Match; station: Station; team: number; assignment?: Assignment };

/** The scouter's upcoming slots (unplayed assigned matches), soonest first. */
export function nextSlotsFor(bundle: EventBundle, scouterId: number, limit = 16): NextSlot[] {
    const byMatch = new Map(bundle.matches.map(m => [m.id, m]));
    const out: NextSlot[] = [];
    for (const a of bundle.assignments) {
        if (a.scouterId !== scouterId) continue;
        const m = byMatch.get(a.matchId);
        if (!m || isPlayed(m)) continue;
        const team = teamAtStation(m, a.station);
        if (!team) continue;
        out.push({ match: m, station: a.station, team, assignment: a });
    }
    return out.sort((x, y) => x.match.ordinal - y.match.ordinal).slice(0, limit);
}

/** The first unplayed match (what the field is on now / next). */
export const currentMatch = (matches: Match[]): Match | undefined => matches.find(m => !isPlayed(m));

/** Our team's next unplayed match. */
export const nextMatchOfTeam = (matches: Match[], team: number): Match | undefined => matchesOfTeam(matches, team).find(m => !isPlayed(m));
