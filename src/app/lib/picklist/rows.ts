import type { GameConfig, TeamAggregate } from '@/game/types';
import type { EventAnalytics } from '@/app/lib/analytics/event-analytics';
import { pickStat, type StatMode } from '@/app/lib/analytics/aggregate';
import { readExternal } from '@/game/external-lookup';
import { fmtInt, fmtNum, fmtPct } from '@/app/lib/format';
import { applyComputedColumns } from './formula';
import { fieldKey, STRUCTURAL_FIELDS } from './fields';
import { isAvailable, type ComputedColumn, type PicklistRow } from './types';

/*
 * A picklist stores decisions only (order, picked / blacklisted, notes). This module joins them with
 * ThunderScout's live analytics for the stat the user picked (Average, Top 80%, Recent 3, Max), the
 * same numbers the Teams page shows, and strips everything but the decisions again before saving.
 */

type Analytics = Pick<EventAnalytics, 'teams' | 'aggregates' | 'external'>;

/** One data column of the picklist: the same columns as the Teams page, by display name. */
export type DataColumn = {
    name: string;
    format: (v: number) => string;
    lowerIsBetter?: boolean;
    /** Tint by value in the heatmap (off for Rank and Matches, as on Teams). */
    heat: boolean;
    /** Shown before the user picks "All metrics" (always true for non-metric columns). */
    byDefault: boolean;
    value: (ctx: TeamContext, mode: StatMode) => number | null | undefined;
};

type TeamContext = { agg: TeamAggregate | undefined; ext: Analytics['external'][number] };

/** Same formats as the Teams page (one decimal, %, whole numbers). */
const num = (v: number) => fmtNum(v);
const formatFor = (f: 'num' | 'pct' | 'int') => (f === 'pct' ? fmtPct : f === 'int' ? fmtInt : num);

/** Picklist data columns for a season, in Teams-page order. */
export function dataColumns(game: GameConfig): DataColumn[] {
    const ext = (key: string, fallback: { source: 'rankings' | 'statbotics' | 'match13' | 'oprs'; candidates: string[] }) =>
        (c: TeamContext) => readExternal(c.ext ?? {}, game.external[key] ?? fallback);
    return [
        { name: 'Rank', format: fmtInt, lowerIsBetter: true, heat: false, byDefault: true, value: ext('rank', { source: 'rankings', candidates: ['rank'] }) },
        { name: 'Matches', format: fmtInt, heat: false, byDefault: true, value: c => c.agg?.n ?? 0 },
        ...game.metrics.map((m): DataColumn => ({
            name: m.shortLabel ?? m.label, format: formatFor(m.format), lowerIsBetter: m.lowerIsBetter, heat: true, byDefault: !!m.defaultColumn,
            value: (c, mode) => pickStat(c.agg?.metrics[m.key], mode),
        })),
        { name: 'Consistency', format: fmtPct, heat: true, byDefault: true, value: c => (c.agg ? c.agg.consistency : null) },
        { name: 'EPA', format: num, heat: true, byDefault: true, value: ext('epaTotal', { source: 'statbotics', candidates: ['epa_total'] }) },
        { name: 'xP', format: num, heat: true, byDefault: true, value: ext('xpTotal', { source: 'match13', candidates: ['xp'] }) },
        { name: 'OPR', format: num, heat: true, byDefault: true, value: ext('tbaOpr', { source: 'oprs', candidates: ['opr'] }) },
    ];
}

/** Every column name of a list, in order: Picklist Order, Team, data columns, then computed columns. */
export const fieldsOf = (columns: DataColumn[], computed: ComputedColumn[]) =>
    [...STRUCTURAL_FIELDS, ...columns.map(c => c.name), ...computed.map(c => c.name)];

/** Key holding the team's nickname on a display row (never saved). */
export const NICKNAME_KEY = '_nickname';

/**
 * Display rows: each stored row (for teams still at the event) plus its live numbers for `mode`, then
 * computed columns. Blacklist rules may move a team to the blacklist here; `strip` keeps that.
 */
export function buildRows(stored: PicklistRow[], analytics: Analytics, columns: DataColumn[], computed: ComputedColumn[], mode: StatMode): PicklistRow[] {
    const aggs = new Map(analytics.aggregates.map(a => [a.team, a]));
    const nick = new Map(analytics.teams.map(t => [t.number, t.nickname]));
    const fields = fieldsOf(columns, computed);
    const joined = stored.filter(r => nick.has(r.teamNumber)).map(r => {
        const ctx: TeamContext = { agg: aggs.get(r.teamNumber), ext: analytics.external[r.teamNumber] ?? {} };
        const row: PicklistRow = { ...r, [NICKNAME_KEY]: nick.get(r.teamNumber) ?? undefined };
        for (const c of columns) {
            const v = c.value(ctx, mode);
            if (typeof v === 'number' && Number.isFinite(v)) row[fieldKey(c.name)] = v;
        }
        return row;
    });
    return applyComputedColumns(joined, computed, fields);
}

/** What is saved for a row: the team, its order and status, and its notes. */
export function strip(rows: PicklistRow[], computed: ComputedColumn[]): PicklistRow[] {
    const noteKeys = computed.filter(c => c.type === 'text').map(c => fieldKey(c.name));
    return rows.map(r => {
        const out: PicklistRow = { teamNumber: r.teamNumber, picklistOrder: r.picklistOrder };
        if (r._prevPicklistOrder !== undefined) out._prevPicklistOrder = r._prevPicklistOrder;
        for (const k of noteKeys) if (typeof r[k] === 'string' && r[k] !== '') out[k] = r[k];
        return out;
    });
}

/**
 * Put display-row edits back into the stored list. Rows for teams no longer at the event are not on
 * screen; they are kept as they were, so a team that returns keeps its place and notes.
 */
export function mergeDisplayEdits(stored: PicklistRow[], display: PicklistRow[], computed: ComputedColumn[]): PicklistRow[] {
    const edited = new Map(strip(display, computed).map(r => [r.teamNumber, r]));
    return stored.map(r => edited.get(r.teamNumber) ?? r);
}

/**
 * Teams at the event that the list does not have yet (a new list, or teams added to the event later)
 * join at the bottom, best first by the season's prediction metric for `mode`.
 */
export function withEventTeams(stored: PicklistRow[], analytics: Analytics, game: GameConfig, mode: StatMode): PicklistRow[] {
    const have = new Set(stored.map(r => r.teamNumber));
    const aggs = new Map(analytics.aggregates.map(a => [a.team, a]));
    const score = (t: number) => pickStat(aggs.get(t)?.metrics[game.predictionMetric], mode);
    const missing = analytics.teams.map(t => t.number).filter(t => !have.has(t))
        .sort((a, b) => (score(b) ?? -Infinity) - (score(a) ?? -Infinity) || a - b);
    if (missing.length === 0) return stored;
    const last = stored.reduce((m, r) => (isAvailable(r) ? Math.max(m, r.picklistOrder) : m), 0);
    return [...stored, ...missing.map((teamNumber, i) => ({ teamNumber, picklistOrder: last + i + 1 }))];
}
