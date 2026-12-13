import type { Metric, RpTarget, SummaryCard } from '../types';
import { RP } from './scoring';

export const metrics: readonly Metric[] = [
    { key: 'contributedPoints', label: 'Contributed points', shortLabel: 'Points', group: 'other', agg: 'mean', format: 'num', defaultColumn: true },
    { key: 'autoFuelOnly', label: 'Auto fuel', group: 'auto', agg: 'mean', format: 'num', defaultColumn: true },
    { key: 'autoPoints', label: 'Auto points', group: 'auto', agg: 'mean', format: 'num' },
    { key: 'autoClimbSuccess', label: 'Auto climb', group: 'auto', agg: 'rate', format: 'pct', defaultColumn: true },
    { key: 'teleopFuelOnly', label: 'Teleop fuel', group: 'teleop', agg: 'mean', format: 'num', defaultColumn: true },
    { key: 'teleopPoints', label: 'Teleop points', group: 'teleop', agg: 'mean', format: 'num' },
    { key: 'deliveredFuel', label: 'Delivery fuel', group: 'teleop', agg: 'mean', format: 'num', defaultColumn: true },
    { key: 'fuelPerMinute', label: 'Fuel / min', group: 'teleop', agg: 'mean', format: 'num' },
    { key: 'endgamePoints', label: 'Climb points', group: 'endgame', agg: 'mean', format: 'num', defaultColumn: true },
    { key: 'endgameClimbLevel', label: 'Best climb', group: 'endgame', agg: 'max', format: 'int' },
    { key: 'endgameClimbSuccess', label: 'Climb success', group: 'endgame', agg: 'rate', format: 'pct' },
    { key: 'towerPoints', label: 'Tower points', group: 'endgame', agg: 'mean', format: 'num' },
    { key: 'didDefense', label: 'Played defense', shortLabel: 'Defense', group: 'other', agg: 'rate', format: 'pct', defaultColumn: true },
    { key: 'defenseRating', label: 'Defense rating', group: 'other', agg: 'mean', format: 'num', onlyWhen: 'didDefense' },
    { key: 'didDelivery', label: 'Did delivery', shortLabel: 'Delivery', group: 'teleop', agg: 'rate', format: 'pct', defaultColumn: true },
    { key: 'deliveryRating', label: 'Delivery rating', group: 'teleop', agg: 'mean', format: 'num', onlyWhen: 'didDelivery' },
    { key: 'deliveryOtherSide', label: 'Delivered other side', group: 'teleop', agg: 'rate', format: 'pct' },
    { key: 'didNotShowUp', label: 'No show', group: 'reliability', agg: 'rate', format: 'pct', lowerIsBetter: true, defaultColumn: true },
    { key: 'minorIssue', label: 'Minor issue', group: 'reliability', agg: 'rate', format: 'pct', lowerIsBetter: true },
    { key: 'majorIssue', label: 'Major issue', group: 'reliability', agg: 'rate', format: 'pct', lowerIsBetter: true, defaultColumn: true },
    { key: 'didRobotFreeze', label: 'Froze', group: 'reliability', agg: 'rate', format: 'pct', lowerIsBetter: true },
    { key: 'didStuckOnFuel', label: 'Stuck on fuel', shortLabel: 'Stuck', group: 'reliability', agg: 'rate', format: 'pct', lowerIsBetter: true },
    { key: 'didCommitFoul', label: 'Fouls', group: 'reliability', agg: 'rate', format: 'pct', lowerIsBetter: true },
];

export const summaryCards: readonly SummaryCard[] = [
    { key: 'best-pick', label: 'Best overall', metric: 'contributedPoints', pick: 'max', accent: 'brand', icon: 'trophy' },
    { key: 'best-auto', label: 'Best auto', metric: 'autoFuelOnly', pick: 'max', accent: 'info', icon: 'bolt' },
    { key: 'best-teleop', label: 'Best teleop', metric: 'teleopFuelOnly', pick: 'max', accent: 'violet', icon: 'rocket' },
    { key: 'best-climb', label: 'Best climber', metric: 'endgamePoints', pick: 'max', accent: 'warn', icon: 'arrow-up' },
];

export const rpTargets: readonly RpTarget[] = [
    { key: 'energized', label: 'Energized', metric: 'totalFuelScored', target: RP.energizedFuel },
    { key: 'supercharged', label: 'Supercharged', metric: 'totalFuelScored', target: RP.superchargedFuel },
    { key: 'traversal', label: 'Traversal', metric: 'towerPoints', target: RP.traversalTowerPoints },
];
