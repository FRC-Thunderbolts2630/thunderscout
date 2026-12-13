import type { SimProfile } from '../types';
import type { MatchAnswers } from './schema';

const clampInt = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, Math.round(v)));
const gauss = (rng: () => number) => {
    const u = Math.max(rng(), 1e-9), v = rng();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
};

/** Plausible 2026 answers for a team of the given strength. Used by demo mode and e2e seeding. */
export function simulate(profile: SimProfile, rng: () => number): MatchAnswers {
    const s = profile.strength;
    const noShow = rng() < 0.03;
    if (noShow) {
        return {
            robotNoShow: true, autoFuel: 0, autoClimb: 'none', teleopFuel: 0, deliveryFuel: 0,
            deliveryActive: false, deliveryInactive: false, deliveryOtherSide: false,
            endClimb: 'none', defense: 'none', robotFreeze: 'none', robotStuck: false, robotFoul: false, notes: '',
        };
    }
    // Split expected points: ~15% auto fuel, ~65% teleop fuel, rest climbs.
    const autoFuel = clampInt(profile.expectedPoints * 0.15 + gauss(rng) * 4, 0, 60);
    const teleopFuel = clampInt(profile.expectedPoints * 0.6 + gauss(rng) * 12, 0, 250);
    const autoClimbP = 0.1 + s * 0.6;
    const autoClimb = rng() < autoClimbP ? (rng() < 0.5 ? 'l1_side' : 'l1_middle') : rng() < 0.15 ? 'failed' : 'none';
    const r = rng();
    const endLevel = r < 0.1 + (1 - s) * 0.3 ? 0 : r < 0.3 + (1 - s) * 0.3 ? 1 : r < 0.7 ? 2 : 3;
    const failed = endLevel > 0 && rng() < 0.08;
    const pos = rng() < 0.5 ? 'middle' : 'side';
    const endClimb = failed ? 'failed' : endLevel === 0 ? 'none' : (`l${endLevel}_${pos}` as MatchAnswers['endClimb']);
    const delivering = rng() < 0.35;
    const deliveryFuel = delivering ? clampInt(10 + s * 30 + gauss(rng) * 8, 1, 120) : 0;
    const defense = rng() < 0.2 ? (rng() < 0.6 ? 'inactive_only' : 'both') : 'none';
    const freezeR = rng();
    const robotFreeze = freezeR < 0.06 ? 'recovered' : freezeR < 0.09 ? 'not_recovered' : 'none';
    return {
        robotNoShow: false,
        autoFuel,
        autoClimb,
        teleopFuel,
        deliveryFuel,
        deliveryActive: delivering && rng() < 0.7,
        deliveryInactive: delivering && rng() < 0.6,
        deliveryOtherSide: delivering && rng() < 0.4,
        endClimb,
        defense,
        defenseRating: defense !== 'none' ? clampInt(2 + s * 3 + gauss(rng), 0, 5) : undefined,
        deliveryRating: delivering ? clampInt(2 + s * 3 + gauss(rng), 0, 5) : undefined,
        robotFreeze,
        robotStuck: rng() < 0.05,
        robotFoul: rng() < 0.07,
        notes: rng() < 0.2 ? ['Fast cycles', 'Good defense', 'Dropped fuel', 'Tippy', 'Slow intake'][Math.floor(rng() * 5)] : '',
    };
}
