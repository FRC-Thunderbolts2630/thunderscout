import { describe, expect, it } from 'vitest';
import { computeDerived } from './derived';
import { defaultAnswers, type MatchAnswers } from './schema';
import { AUTO_CLIMB_L1_POINTS } from './scoring';

const a = (over: Partial<MatchAnswers>): MatchAnswers => ({ ...defaultAnswers, ...over });

describe('2026 derived metrics', () => {
    it('zero report has zero everything', () => {
        const d = computeDerived(defaultAnswers);
        expect(d.contributedPoints).toBe(0);
        expect(d.didNotShowUp).toBe(0);
        expect(d.endgameClimbLevel).toBe(0);
    });

    it('scores fuel at 1 point and the auto L1 climb at 15', () => {
        const d = computeDerived(a({ autoFuel: 12, autoClimb: 'l1_middle', teleopFuel: 40 }));
        expect(AUTO_CLIMB_L1_POINTS).toBe(15);
        expect(d.autoPoints).toBe(12 + 15);
        expect(d.autoClimbSuccess).toBe(1);
        expect(d.teleopPoints).toBe(40);
        expect(d.contributedPoints).toBe(27 + 40);
        expect(d.totalFuelScored).toBe(52);
    });

    it('maps endgame climbs to 10/20/30 regardless of side or middle', () => {
        expect(computeDerived(a({ endClimb: 'l1_side' })).endgamePoints).toBe(10);
        expect(computeDerived(a({ endClimb: 'l2_middle' })).endgamePoints).toBe(20);
        expect(computeDerived(a({ endClimb: 'l3_side' })).endgamePoints).toBe(30);
        expect(computeDerived(a({ endClimb: 'failed' })).endgamePoints).toBe(0);
        expect(computeDerived(a({ endClimb: 'failed' })).endgameClimbAttempted).toBe(1);
        expect(computeDerived(a({ endClimb: 'l3_side' })).endgameClimbLevel).toBe(3);
    });

    it('a no-show zeroes every scoring metric but keeps the no-show flag', () => {
        const d = computeDerived(a({ robotNoShow: true, autoFuel: 20, teleopFuel: 50, endClimb: 'l3_side', deliveryFuel: 10, defense: 'both', defenseRating: 4 }));
        expect(d.didNotShowUp).toBe(1);
        expect(d.contributedPoints).toBe(0);
        expect(d.endgamePoints).toBe(0);
        expect(d.deliveredFuel).toBe(0);
        expect(d.didDefense).toBe(0);
        expect(d.defenseRating).toBe(0);
    });

    it('freeze maps to minor/major issue', () => {
        expect(computeDerived(a({ robotFreeze: 'recovered' })).minorIssue).toBe(1);
        expect(computeDerived(a({ robotFreeze: 'recovered' })).majorIssue).toBe(0);
        expect(computeDerived(a({ robotFreeze: 'not_recovered' })).majorIssue).toBe(1);
        expect(computeDerived(a({ robotFreeze: 'not_recovered' })).didRobotRecovered).toBe(0);
    });

    it('delivery counts fuel but not points; ratings only when relevant', () => {
        const d = computeDerived(a({ deliveryFuel: 25, deliveryRating: 4, deliveryOtherSide: true }));
        expect(d.deliveredFuel).toBe(25);
        expect(d.didDelivery).toBe(1);
        expect(d.deliveryRating).toBe(4);
        expect(d.deliveryOtherSide).toBe(1);
        expect(d.contributedPoints).toBe(0);
        const none = computeDerived(a({ deliveryRating: 4 }));
        expect(none.didDelivery).toBe(0);
        expect(none.deliveryRating).toBe(0);
    });

    it('RP shares use the 100 / 360 fuel and 50 tower thresholds', () => {
        const d = computeDerived(a({ autoFuel: 10, teleopFuel: 40, autoClimb: 'l1_side', endClimb: 'l2_side' }));
        expect(d.energizedShare).toBeCloseTo(0.5);
        expect(d.superchargedShare).toBeCloseTo(50 / 360);
        expect(d.towerPoints).toBe(15 + 20);
        expect(d.traversalShare).toBeCloseTo(35 / 50);
    });
});
