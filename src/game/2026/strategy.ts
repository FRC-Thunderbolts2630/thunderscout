import type { StrategyContext, StrategyHint } from '../types';
import { RP } from './scoring';

const START_LABEL: Record<string, string> = { left: 'left', center: 'center', right: 'right' };
const mean = (ctx: StrategyContext, t: number, k: string) => { const m = ctx.aggs[t]?.metrics[k]; return m && m.n > 0 ? m.mean : null; };
const list = (ts: number[]) => (ts.length <= 2 ? ts.join(' and ') : `${ts.slice(0, -1).join(', ')} and ${ts[ts.length - 1]}`);

/** REBUILT pre-match tips: auto start and climb conflicts, the threat, a defender, a feeder. */
export function strategyHints(ctx: StrategyContext): StrategyHint[] {
    const hints: StrategyHint[] = [];
    const ours = [...ctx.ours];

    // Two or more robots that want the same auto start.
    const byStart = new Map<string, number[]>();
    for (const t of ours) {
        const s = ctx.pits[t]?.preferredStart;
        if (typeof s === 'string' && START_LABEL[s]) byStart.set(s, [...(byStart.get(s) ?? []), t]);
    }
    for (const [s, ts] of byStart) if (ts.length > 1) hints.push({ tone: 'warn', text: `Auto start conflict: ${list(ts)} ${ts.length === 2 ? 'both' : 'all'} prefer ${START_LABEL[s]}. Agree on starts in the queue.` });

    // Robots that can only climb in one position, and it is the same one.
    const byOnlyPos = new Map<string, number[]>();
    for (const t of ours) {
        const p = ctx.pits[t]?.climbPositions;
        if (Array.isArray(p) && p.length === 1) byOnlyPos.set(String(p[0]), [...(byOnlyPos.get(String(p[0])) ?? []), t]);
    }
    for (const [pos, ts] of byOnlyPos) if (ts.length > 1) hints.push({ tone: 'warn', text: `Climb conflict: ${list(ts)} can only climb in the ${pos} position.` });

    // Biggest opponent threat.
    const threat = ctx.opponents.map(t => ({ t, v: mean(ctx, t, 'contributedPoints') ?? 0 })).sort((a, b) => b.v - a.v)[0];
    if (threat && threat.v > 0) hints.push({ tone: 'info', text: `Biggest threat: ${threat.t}, about ${Math.round(threat.v)} points a match. Slow them down first.` });

    // Defender: the partner who scores least and has played defense (we never send ourselves by default).
    const partners = ours.filter(t => t !== ctx.ourTeam);
    const scored = partners.map(t => ({ t, pts: mean(ctx, t, 'contributedPoints'), def: mean(ctx, t, 'didDefense') ?? 0, rating: mean(ctx, t, 'defenseRating') ?? 0 }))
        .filter(x => x.pts !== null);
    const allPts = ours.map(t => mean(ctx, t, 'contributedPoints') ?? 0);
    const share = (pts: number) => pts / (allPts.reduce((a, v) => a + v, 0) || 1);
    const defender = scored.filter(x => x.def > 0).sort((a, b) => share(a.pts!) - share(b.pts!) || b.rating - a.rating)[0];
    if (defender && share(defender.pts!) < 0.3) hints.push({ tone: 'info', text: `Defender: ${defender.t} plays defense in ${Math.round(defender.def * 100)}% of matches and scores ${Math.round(share(defender.pts!) * 100)}% of our points.` });

    // Feeder: when the alliance is short of the Energized fuel target, the best delivery partner feeds.
    const fuel = ours.reduce((a, t) => a + (mean(ctx, t, 'totalFuelScored') ?? 0), 0);
    const feeder = partners.map(t => ({ t, d: mean(ctx, t, 'didDelivery') ?? 0 })).sort((a, b) => b.d - a.d)[0];
    if (fuel < RP.energizedFuel && feeder && feeder.d > 0) hints.push({ tone: 'info', text: `Energized needs ${RP.energizedFuel} fuel and we average ${Math.round(fuel)}: ${feeder.t} delivers in ${Math.round(feeder.d * 100)}% of matches, use them to feed.` });

    return hints;
}
