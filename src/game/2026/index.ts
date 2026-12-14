import type { GameConfig } from '../types';
import { matchForm, FORM_VERSION } from './match-form';
import { pitForm } from './pit-form';
import { answersSchema, defaultAnswers, defaultPit, pitSchema, type MatchAnswers } from './schema';
import { computeDerived, type Derived2026 } from './derived';
import { metrics, rpTargets, summaryCards } from './metrics';
import { exportColumns, extendedColumns } from './export';
import { external } from './external';
import { simulate } from './simulate';
import { strategyHints } from './strategy';
import { AUTO_SECONDS, TELEOP_SECONDS } from './scoring';

export const game2026: GameConfig<MatchAnswers, Derived2026> = {
    year: 2026,
    name: 'REBUILT',
    formVersion: FORM_VERSION,
    matchForm,
    pitForm,
    answersSchema,
    pitSchema,
    defaultAnswers,
    defaultPit,
    requiredAnswers: ['endClimb', 'defense', 'robotFreeze'],
    noShowId: 'robotNoShow',
    computeDerived,
    metrics,
    predictionMetric: 'contributedPoints',
    summaryCards,
    rpTargets,
    officialScore: (breakdown) => {
        const total = Number(breakdown.totalPoints);
        if (!Number.isFinite(total)) return null;
        const fouls = Number(breakdown.foulPoints ?? 0);
        return total - (Number.isFinite(fouls) ? fouls : 0);
    },
    exportColumns,
    extendedExportColumns: extendedColumns,
    external,
    softFlags: (a, d, ctx) => {
        const flags: string[] = [];
        if (a.autoFuel > 60) flags.push(`Auto fuel ${a.autoFuel} looks high`);
        if (a.teleopFuel > 200) flags.push(`Teleop fuel ${a.teleopFuel} looks high`);
        if (a.deliveryFuel > 150) flags.push(`Delivery fuel ${a.deliveryFuel} looks high`);
        if (d.endgameClimbLevel === 3 && a.robotFreeze === 'not_recovered') flags.push('L3 climb but robot never recovered from a freeze');
        if (ctx.activeSeconds !== undefined && ctx.activeSeconds < 60 && !a.robotNoShow) flags.push('Form completed in under a minute');
        return flags;
    },
    matchSeconds: { auto: AUTO_SECONDS, teleop: TELEOP_SECONDS },
    strategyHints,
    simulate,
};
