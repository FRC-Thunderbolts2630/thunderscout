import type { GameConfig } from '@/game/types';
import type { Match, MatchReport } from '@/app/lib/types';
import { solveLinear } from './stats';

export type SprRow = { scouterId: number; name: string; spr: number; alliances: number; meanAbsErr: number };
export type SprAllianceRow = { matchKey: string; alliance: 'red' | 'blue'; official: number; scouted: number; errDiff: number; scouters: { id: number; name: string; team: number; points: number }[] };
export type SprResult = { rows: SprRow[]; alliances: SprAllianceRow[]; skipped: number };

/**
 * Scouter Performance Rating (Scoutradioz): for each alliance-match with all
 * three robots scouted, e = |Σ scouted points − official points|; attribute
 * e to the scouters by least squares (AᵀA + λI) s = Aᵀe. Lower is better.
 */
export function computeSpr(matches: Match[], reports: MatchReport[], game: GameConfig<any, any>): SprResult {
    const key = game.predictionMetric;
    const byMatch = new Map<string, MatchReport[]>();
    for (const r of reports) if (r.status !== 'void') byMatch.set(r.matchKey, [...(byMatch.get(r.matchKey) ?? []), r]);
    const scouters = new Map<number, string>();
    const rows: { scouterIds: number[]; e: number }[] = [];
    const alliances: SprAllianceRow[] = [];
    let skipped = 0;

    for (const m of matches) {
        if (!m.scoreBreakdown) continue;
        for (const side of ['red', 'blue'] as const) {
            const breakdown = m.scoreBreakdown[side];
            const official = breakdown ? game.officialScore(breakdown) : null;
            if (official === null) continue;
            const teams = side === 'red' ? m.redTeams : m.blueTeams;
            const picked: MatchReport[] = [];
            for (const t of teams) {
                const cands = (byMatch.get(m.key) ?? []).filter(r => r.teamNumber === t);
                // prefer submitted over flagged, then latest
                cands.sort((a, b) => (a.status === b.status ? b.receivedAt.localeCompare(a.receivedAt) : a.status === 'submitted' ? -1 : 1));
                if (cands[0]) picked.push(cands[0]);
            }
            if (picked.length < 3) { skipped++; continue; }
            const scouted = picked.reduce((a, r) => a + Number(r.derived[key] ?? 0), 0);
            const e = Math.abs(scouted - official);
            for (const r of picked) scouters.set(r.scouterId, r.scouterName);
            rows.push({ scouterIds: picked.map(r => r.scouterId), e });
            alliances.push({ matchKey: m.key, alliance: side, official, scouted, errDiff: e, scouters: picked.map(r => ({ id: r.scouterId, name: r.scouterName, team: r.teamNumber, points: Number(r.derived[key] ?? 0) })) });
        }
    }

    const ids = [...scouters.keys()];
    const idx = new Map(ids.map((id, i) => [id, i]));
    const n = ids.length;
    const M = Array.from({ length: n }, () => new Array<number>(n).fill(0));
    const v = new Array<number>(n).fill(0);
    const count = new Array<number>(n).fill(0);
    const errSum = new Array<number>(n).fill(0);
    for (const row of rows) {
        for (const a of row.scouterIds) {
            const i = idx.get(a)!;
            v[i] += row.e; count[i]++; errSum[i] += row.e;
            for (const b of row.scouterIds) M[i][idx.get(b)!] += 1;
        }
    }
    for (let i = 0; i < n; i++) M[i][i] += 1e-6; // ridge: keeps a disconnected scouter graph solvable
    const s = n ? solveLinear(M, v) ?? new Array<number>(n).fill(0) : [];
    const out: SprRow[] = ids.map((id, i) => ({ scouterId: id, name: scouters.get(id)!, spr: Math.round(s[i] * 10) / 10, alliances: count[i], meanAbsErr: count[i] ? Math.round((errSum[i] / count[i]) * 10) / 10 : 0 }));
    out.sort((a, b) => a.spr - b.spr);
    return { rows: out, alliances, skipped };
}
