import { AUTO_CLIMB_L1_POINTS, ENDGAME_CLIMB_POINTS, FUEL_POINTS, RP, TELEOP_SECONDS } from './scoring';
import type { MatchAnswers } from './schema';

export type Derived2026 = {
    autoFuelOnly: number;
    teleopFuelOnly: number;
    deliveredFuel: number;
    totalFuelScored: number;
    autoPoints: number;
    autoClimbSuccess: number;
    teleopPoints: number;
    endgamePoints: number;
    endgameClimbLevel: number;
    endgameClimbSuccess: number;
    endgameClimbAttempted: number;
    contributedPoints: number;
    towerPoints: number;
    didDelivery: number;
    deliveryOtherSide: number;
    deliveryRating: number;
    didDefense: number;
    defenseRating: number;
    didRobotFreeze: number;
    didRobotRecovered: number;
    minorIssue: number;
    majorIssue: number;
    didStuckOnFuel: number;
    didCommitFoul: number;
    didNotShowUp: number;
    fuelPerMinute: number;
    /** Share of the Energized / Supercharged / Traversal RP thresholds this robot alone covers. */
    energizedShare: number;
    superchargedShare: number;
    traversalShare: number;
};

const b = (v: boolean | undefined) => (v ? 1 : 0);

export function computeDerived(a: MatchAnswers): Derived2026 {
    const alive = a.robotNoShow ? 0 : 1;
    const autoFuel = alive * a.autoFuel;
    const teleopFuel = alive * a.teleopFuel;
    const delivered = alive * a.deliveryFuel;
    const autoClimbSuccess = alive * b(a.autoClimb === 'l1_side' || a.autoClimb === 'l1_middle');
    const autoPoints = autoFuel * FUEL_POINTS + autoClimbSuccess * AUTO_CLIMB_L1_POINTS;
    const teleopPoints = teleopFuel * FUEL_POINTS;
    const level = a.endClimb.startsWith('l1') ? 1 : a.endClimb.startsWith('l2') ? 2 : a.endClimb.startsWith('l3') ? 3 : 0;
    const endgamePoints = alive * (level === 1 ? ENDGAME_CLIMB_POINTS.l1 : level === 2 ? ENDGAME_CLIMB_POINTS.l2 : level === 3 ? ENDGAME_CLIMB_POINTS.l3 : 0);
    const didDelivery = alive * b(delivered > 0 || a.deliveryActive || a.deliveryInactive);
    const didDefense = alive * b(a.defense !== 'none');
    const towerPoints = autoClimbSuccess * AUTO_CLIMB_L1_POINTS + endgamePoints;
    return {
        autoFuelOnly: autoFuel,
        teleopFuelOnly: teleopFuel,
        deliveredFuel: delivered,
        totalFuelScored: autoFuel + teleopFuel,
        autoPoints,
        autoClimbSuccess,
        teleopPoints,
        endgamePoints,
        endgameClimbLevel: alive * level,
        endgameClimbSuccess: alive * b(level > 0),
        endgameClimbAttempted: alive * b(a.endClimb !== 'none'),
        contributedPoints: autoPoints + teleopPoints + endgamePoints,
        towerPoints,
        didDelivery,
        deliveryOtherSide: alive * b(a.deliveryOtherSide),
        deliveryRating: didDelivery ? (a.deliveryRating ?? 0) : 0,
        didDefense,
        defenseRating: didDefense ? (a.defenseRating ?? 0) : 0,
        didRobotFreeze: alive * b(a.robotFreeze !== 'none'),
        didRobotRecovered: alive * b(a.robotFreeze === 'recovered'),
        minorIssue: alive * b(a.robotFreeze === 'recovered'),
        majorIssue: alive * b(a.robotFreeze === 'not_recovered'),
        didStuckOnFuel: alive * b(a.robotStuck),
        didCommitFoul: alive * b(a.robotFoul),
        didNotShowUp: b(a.robotNoShow),
        fuelPerMinute: (teleopFuel / TELEOP_SECONDS) * 60,
        energizedShare: (autoFuel + teleopFuel) / RP.energizedFuel,
        superchargedShare: (autoFuel + teleopFuel) / RP.superchargedFuel,
        traversalShare: towerPoints / RP.traversalTowerPoints,
    };
}
