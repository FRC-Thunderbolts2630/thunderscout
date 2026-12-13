import type { GameConfig, TeamAggregate } from '@/game/types';
import { normalCdf } from './stats';

export type AlliancePrediction = { teams: number[]; mean: number; sd: number; perTeam: { team: number; mean: number; sd: number; n: number }[] };
export type MatchPrediction = {
    red: AlliancePrediction; blue: AlliancePrediction;
    /** P(red wins) */
    pRed: number;
    rp: { red: Record<string, number>; blue: Record<string, number> };
    /** teams without any data */
    missing: number[];
};

/**
 * Normal-approximation predictor (Scoutradioz/Lovat style): each team's
 * prediction metric ~ N(mean, sd); alliances sum; P(red) = Φ(Δμ / √(σr²+σb²)).
 * Teams with < 2 reports borrow the event-median sd.
 */
export function predictMatch(aggs: Map<number, TeamAggregate>, game: GameConfig<any, any>, red: number[], blue: number[]): MatchPrediction {
    const key = game.predictionMetric;
    const sds = [...aggs.values()].map(a => a.metrics[key]?.sd ?? 0).filter(s => s > 0).sort((a, b) => a - b);
    const medianSd = sds.length ? sds[Math.floor(sds.length / 2)] : 10;
    const missing: number[] = [];
    const alliance = (teams: number[]): AlliancePrediction => {
        const perTeam = teams.map(t => {
            const s = aggs.get(t)?.metrics[key];
            if (!s || s.n === 0) { missing.push(t); return { team: t, mean: 0, sd: medianSd, n: 0 }; }
            return { team: t, mean: s.mean, sd: s.n >= 2 ? s.sd : medianSd, n: s.n };
        });
        return { teams, perTeam, mean: perTeam.reduce((a, p) => a + p.mean, 0), sd: Math.sqrt(perTeam.reduce((a, p) => a + p.sd ** 2, 0)) };
    };
    const r = alliance(red), b = alliance(blue);
    const denom = Math.sqrt(r.sd ** 2 + b.sd ** 2) || 1;
    const pRed = normalCdf((r.mean - b.mean) / denom);
    const rp = { red: {} as Record<string, number>, blue: {} as Record<string, number> };
    for (const t of game.rpTargets) {
        for (const [side, teams] of [['red', red], ['blue', blue]] as const) {
            const parts = teams.map(tm => aggs.get(tm)?.metrics[t.metric]).map(s => ({ mean: s?.mean ?? 0, sd: s && s.n >= 2 ? s.sd : medianSd }));
            const mu = parts.reduce((a, p) => a + p.mean, 0), sig = Math.sqrt(parts.reduce((a, p) => a + p.sd ** 2, 0)) || 1;
            rp[side][t.key] = 1 - normalCdf((t.target - mu) / sig);
        }
    }
    return { red: r, blue: b, pRed, rp, missing: [...new Set(missing)] };
}
