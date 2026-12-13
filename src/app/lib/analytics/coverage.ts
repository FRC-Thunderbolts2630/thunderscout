import type { Assignment, Match, MatchReport, Station } from '@/app/lib/types';
import { STATIONS, teamAtStation } from '@/app/lib/types';
import { isPlayed } from '@/app/lib/schedule';

export type SlotStatus = 'done' | 'done_by_other' | 'duplicate' | 'missing' | 'future' | 'no_show';
export type Slot = { station: Station; team: number | undefined; assigned?: { id: number; name: string }; reports: { id: string; scouterId: number; scouterName: string; status: string }[]; status: SlotStatus };
export type CoverageRow = { match: Match; slots: Slot[] };
export type ScouterCoverage = { scouterId: number; name: string; assigned: number; done: number; covered: number; missed: number };
export type Coverage = { rows: CoverageRow[]; scouters: ScouterCoverage[]; totals: { played: number; scouted: number; missing: number; duplicates: number } };

export function computeCoverage(matches: Match[], assignments: Assignment[], reports: MatchReport[], scouterNames: Map<number, string>): Coverage {
    const byMatch = new Map<string, MatchReport[]>();
    for (const r of reports) if (r.status !== 'void') byMatch.set(r.matchKey, [...(byMatch.get(r.matchKey) ?? []), r]);
    const assigned = new Map<string, Assignment>();
    for (const a of assignments) assigned.set(`${a.matchId}:${a.station}`, a);
    const per = new Map<number, ScouterCoverage>();
    const sc = (id: number) => { let c = per.get(id); if (!c) { c = { scouterId: id, name: scouterNames.get(id) ?? `#${id}`, assigned: 0, done: 0, covered: 0, missed: 0 }; per.set(id, c); } return c; };
    const totals = { played: 0, scouted: 0, missing: 0, duplicates: 0 };

    const rows = matches.filter(m => !m.isStale).map(m => {
        const played = isPlayed(m);
        if (played) totals.played++;
        const slots = STATIONS.map((station): Slot => {
            const team = teamAtStation(m, station);
            const a = assigned.get(`${m.id}:${station}`);
            const rs = (byMatch.get(m.key) ?? []).filter(r => r.teamNumber === team).map(r => ({ id: r.id, scouterId: r.scouterId, scouterName: r.scouterName, status: r.status }));
            let status: SlotStatus;
            if (rs.length === 0) status = played ? 'missing' : 'future';
            else if (rs.length > 1) status = 'duplicate';
            else if (a && rs[0].scouterId !== a.scouterId) status = 'done_by_other';
            else status = 'done';
            if (a) {
                const c = sc(a.scouterId);
                c.assigned++;
                if (status === 'done' || (status === 'duplicate' && rs.some(r => r.scouterId === a.scouterId))) c.done++;
                else if (status === 'missing') c.missed++;
                if (status === 'done_by_other') sc(rs[0].scouterId).covered++;
            } else if (rs.length) sc(rs[0].scouterId).covered++;
            if (played && rs.length === 0) totals.missing++;
            if (rs.length > 1) totals.duplicates++;
            if (rs.length) totals.scouted++;
            return { station, team, assigned: a ? { id: a.scouterId, name: scouterNames.get(a.scouterId) ?? `#${a.scouterId}` } : undefined, reports: rs, status };
        });
        return { match: m, slots };
    });
    return { rows, scouters: [...per.values()].sort((a, b) => a.name.localeCompare(b.name)), totals };
}
