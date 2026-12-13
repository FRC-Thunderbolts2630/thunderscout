import type { GameConfig, Metric, MetricStats, TeamAggregate } from '@/game/types';
import type { MatchReport } from '@/app/lib/types';
import { ema, mean, percentile, sd } from './stats';

export type ReportLike = Pick<MatchReport, 'teamNumber' | 'matchKey' | 'derived' | 'status' | 'scouterId'> & { ordinal: number };

/** Keep one report per (team, match): prefer submitted over flagged, then the most recently received. */
export function dedupeReports(reports: MatchReport[], ordinalOf: (matchKey: string) => number | undefined, includeFlagged: boolean): ReportLike[] {
    const best = new Map<string, MatchReport>();
    for (const r of reports) {
        if (r.status === 'void') continue;
        if (r.status === 'flagged' && !includeFlagged) continue;
        const k = `${r.teamNumber}:${r.matchKey}`;
        const cur = best.get(k);
        if (!cur || (cur.status === 'flagged' && r.status === 'submitted') || (cur.status === r.status && r.receivedAt > cur.receivedAt)) best.set(k, r);
    }
    return [...best.values()].map(r => ({ teamNumber: r.teamNumber, matchKey: r.matchKey, derived: r.derived, status: r.status, scouterId: r.scouterId, ordinal: ordinalOf(r.matchKey) ?? Number.MAX_SAFE_INTEGER }));
}

function statsFor(values: { matchKey: string; ordinal: number; value: number }[]): MetricStats {
    const xs = values.map(v => v.value);
    const sorted = [...xs].sort((a, b) => a - b);
    const top = sorted.slice(-12);
    return {
        n: xs.length,
        mean: mean(xs),
        ema: ema(xs),
        sd: sd(xs),
        min: sorted[0] ?? 0,
        max: sorted[sorted.length - 1] ?? 0,
        capability: percentile(top, 0.9),
        series: values,
    };
}

/** Per-team aggregates over every metric in the game config. */
export function aggregateEvent(reports: ReportLike[], game: GameConfig<any, any>): Map<number, TeamAggregate> {
    const byTeam = new Map<number, ReportLike[]>();
    for (const r of reports) byTeam.set(r.teamNumber, [...(byTeam.get(r.teamNumber) ?? []), r]);
    const out = new Map<number, TeamAggregate>();
    for (const [team, rs] of byTeam) {
        const ordered = [...rs].sort((a, b) => a.ordinal - b.ordinal);
        const metrics: Record<string, MetricStats> = {};
        for (const m of game.metrics as readonly Metric[]) {
            const vals = ordered
                .filter(r => !m.onlyWhen || (r.derived[m.onlyWhen] ?? 0) > 0)
                .map(r => ({ matchKey: r.matchKey, ordinal: r.ordinal, value: Number(r.derived[m.key] ?? 0) }));
            metrics[m.key] = statsFor(vals);
        }
        // Keys the predictor and RP meters need even when they are not display metrics.
        for (const key of [game.predictionMetric, ...game.rpTargets.map(t => t.metric)]) {
            if (!metrics[key]) metrics[key] = statsFor(ordered.map(r => ({ matchKey: r.matchKey, ordinal: r.ordinal, value: Number(r.derived[key] ?? 0) })));
        }
        const pm = metrics[game.predictionMetric];
        out.set(team, {
            team,
            n: ordered.length,
            metrics,
            consistency: pm.mean > 0 ? Math.max(0, Math.min(1, 1 - pm.sd / pm.mean)) : 0,
            lastMatchOrdinal: ordered.length ? ordered[ordered.length - 1].ordinal : null,
        });
    }
    return out;
}

export type StatMode = 'mean' | 'ema' | 'capability';
export const pickStat = (s: MetricStats | undefined, mode: StatMode): number | null => (s && s.n > 0 ? s[mode] : null);

/** Event-wide min/max per metric for heatmap normalisation. */
export function metricRanges(aggs: Iterable<TeamAggregate>, mode: StatMode): Record<string, { min: number; max: number }> {
    const out: Record<string, { min: number; max: number }> = {};
    for (const a of aggs) for (const [k, s] of Object.entries(a.metrics)) {
        const v = pickStat(s, mode);
        if (v === null) continue;
        const r = out[k] ?? { min: Infinity, max: -Infinity };
        r.min = Math.min(r.min, v); r.max = Math.max(r.max, v);
        out[k] = r;
    }
    return out;
}
