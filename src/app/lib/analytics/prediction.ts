import type { ExternalStats, GameConfig, TeamAggregate } from '@/game/types';
import { readExternal } from '@/game/external-lookup';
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
 * Teams with < 2 reports borrow the event-median sd; teams with no reports
 * also borrow the event-median mean, so early-event odds are not skewed by zeros.
 */
export function predictMatch(aggs: Map<number, TeamAggregate>, game: GameConfig<any, any>, red: number[], blue: number[]): MatchPrediction {
    const key = game.predictionMetric;
    const sds = [...aggs.values()].map(a => a.metrics[key]?.sd ?? 0).filter(s => s > 0).sort((a, b) => a - b);
    const medianSd = sds.length ? sds[Math.floor(sds.length / 2)] : 10;
    const means = [...aggs.values()].map(x => x.metrics[key]).filter(m => m && m.n > 0).map(m => m.mean).sort((x, y) => x - y);
    const medianMean = means.length ? means[Math.floor(means.length / 2)] : 0;
    const missing: number[] = [];
    const alliance = (teams: number[]): AlliancePrediction => {
        const perTeam = teams.map(t => {
            const s = aggs.get(t)?.metrics[key];
            if (!s || s.n === 0) { missing.push(t); return { team: t, mean: medianMean, sd: medianSd, n: 0 }; }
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

export type ExternalTeam = { team: number; mean: number; sd: number; epa: number | null; xp: number | null };
export type ExternalAlliance = { teams: number[]; mean: number; sd: number; perTeam: ExternalTeam[] };
export type ExternalPrediction = {
    red: ExternalAlliance; blue: ExternalAlliance;
    /** P(red wins) */
    pRed: number;
    /** How many of the six teams had each source. */
    sources: { epa: number; xp: number };
    /** teams with neither EPA nor xP (they borrow the median) */
    missing: number[];
};

/**
 * Same normal model as predictMatch, on public ratings instead of our scouting:
 * a team's strength is the mean of Statbotics EPA and match13 xP (whichever exist,
 * both are expected points per robot); its spread is sqrt(match13 xVar), else the
 * Statbotics EPA sd, else the median spread of the other teams. Null when no team has either rating.
 */
export function predictMatchExternal(external: Record<number, ExternalStats>, game: GameConfig<any, any>, red: number[], blue: number[]): ExternalPrediction | null {
    const read = (t: number, k: string) => {
        const spec = game.external[k];
        return spec ? readExternal(external[t] ?? {}, spec) ?? null : null;
    };
    const raw = [...red, ...blue].map(t => {
        const epa = read(t, 'epaTotal'), xp = read(t, 'xpTotal');
        const vals = [epa, xp].filter((v): v is number => v !== null);
        const xVar = read(t, 'xpVar'), epaSd = read(t, 'epaSd');
        const sd = xVar !== null && xVar > 0 ? Math.sqrt(xVar) : epaSd !== null && epaSd > 0 ? epaSd : null;
        return { team: t, epa, xp, mean: vals.length ? vals.reduce((a, v) => a + v, 0) / vals.length : null, sd };
    });
    if (!raw.some(r => r.mean !== null)) return null;
    const median = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : 0; };
    const medianMean = median(raw.flatMap(r => (r.mean === null ? [] : [r.mean])));
    const medianSd = median(raw.flatMap(r => (r.sd === null ? [] : [r.sd]))) || Math.max(10, medianMean * 0.25);
    const byTeam = new Map(raw.map(r => [r.team, { team: r.team, epa: r.epa, xp: r.xp, mean: r.mean ?? medianMean, sd: r.sd ?? medianSd }]));
    const alliance = (teams: number[]): ExternalAlliance => {
        const perTeam = teams.map(t => byTeam.get(t)!);
        return { teams, perTeam, mean: perTeam.reduce((a, p) => a + p.mean, 0), sd: Math.sqrt(perTeam.reduce((a, p) => a + p.sd ** 2, 0)) };
    };
    const r = alliance(red), b = alliance(blue);
    const pRed = normalCdf((r.mean - b.mean) / (Math.sqrt(r.sd ** 2 + b.sd ** 2) || 1));
    return {
        red: r, blue: b, pRed,
        sources: { epa: raw.filter(x => x.epa !== null).length, xp: raw.filter(x => x.xp !== null).length },
        missing: raw.filter(x => x.mean === null).map(x => x.team),
    };
}
