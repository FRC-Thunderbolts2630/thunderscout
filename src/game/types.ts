import type { ZodType, ZodTypeDef } from 'zod';

/*
 * The season contract. Everything game-specific (form, scoring, derived metrics,
 * analytics metric list, picklist export, external data keys) implements this
 * interface from inside src/game/<year>/. Nothing outside that folder may import
 * a season's ids or constants: pages, API routes, analytics and export all
 * receive the game via gameForYear(event.year).
 */

export type Answers = Record<string, unknown>;
export type Derived = Record<string, number>;

export type ShowWhen = (answers: Answers) => boolean;

type Base = { id: string; label: string; hint?: string; showWhen?: ShowWhen };

export type Option = { value: string; label: string; hint?: string };

export type CounterElement = Base & { type: 'counter'; steps: readonly number[]; min?: number; max?: number; accent?: 'brand' | 'info' };
export type CheckboxElement = Base & { type: 'checkbox' };
/** Single choice shown as big buttons. */
export type SegmentedElement = Base & { type: 'segmented'; options: readonly Option[]; required?: boolean; columns?: number };
/** Multiple choice shown as big buttons. */
export type MultiElement = Base & { type: 'multi'; options: readonly Option[]; columns?: number };
export type RatingElement = Base & { type: 'rating'; min?: number; max: number; labels?: readonly string[] };
export type NumberElement = Base & { type: 'number'; min?: number; max?: number; step?: number; unit?: string };
export type TextElement = Base & { type: 'text'; maxLength: number; rows?: number; quickNotes?: readonly string[] };
export type PhotosElement = Base & { type: 'photos'; max: number };

export type Element =
    | CounterElement | CheckboxElement | SegmentedElement | MultiElement
    | RatingElement | NumberElement | TextElement | PhotosElement;

export type Stage = 'pregame' | 'auto' | 'teleop' | 'endgame' | 'post';
export const STAGES: readonly Stage[] = ['pregame', 'auto', 'teleop', 'endgame', 'post'];
export const STAGE_LABELS: Record<Stage, string> = { pregame: 'Pre', auto: 'Auto', teleop: 'Teleop', endgame: 'End', post: 'Post' };

export type Section = {
    id: string;
    title: string;
    description?: string;
    /** Match forms group sections into stages; pit forms leave it undefined. */
    stage?: Stage;
    elements: readonly Element[];
};

export type FormDefinition = { version: string; sections: readonly Section[] };

export type MetricGroup = 'auto' | 'teleop' | 'endgame' | 'reliability' | 'other';
export type MetricAgg = 'mean' | 'rate' | 'max' | 'sum';
export type MetricFormat = 'num' | 'pct' | 'int';

export type Metric = {
    /** Key in the derived record (or in answers when source === 'answer'). */
    key: string;
    label: string;
    shortLabel?: string;
    group: MetricGroup;
    agg: MetricAgg;
    format: MetricFormat;
    lowerIsBetter?: boolean;
    /** Only average over reports where this derived key is truthy (e.g. defense rating over defense matches). */
    onlyWhen?: string;
    /** Show in the default /teams column set. */
    defaultColumn?: boolean;
};

export type MetricStats = {
    n: number;
    mean: number;
    sd: number;
    min: number;
    max: number;
    /** Mean after dropping the worst floor(20% of n) matches (highest ones for lower-is-better metrics). */
    top80: number;
    /** Mean of the last 3 matches by match order (all when fewer). */
    recent3: number;
    /** Best recorded value: max, or min for lower-is-better metrics. */
    best: number;
    series: { matchKey: string; ordinal: number; value: number }[];
};

export type TeamAggregate = {
    team: number;
    /** Reports counted. */
    n: number;
    metrics: Record<string, MetricStats>;
    /** 1 - sd/mean of the prediction metric, clamped to [0,1]. */
    consistency: number;
    lastMatchOrdinal: number | null;
};

export type ExternalStats = {
    rankings?: Record<string, unknown>;
    oprs?: Record<string, unknown>;
    coprs?: Record<string, unknown>;
    statbotics?: Record<string, unknown>;
    match13?: Record<string, unknown>;
};

export type ExportContext = {
    team: number;
    agg: TeamAggregate | undefined;
    pit: Answers | undefined;
    ext: ExternalStats;
    /** Which per-team statistic to export (see StatMode in lib/analytics/aggregate). */
    mode: 'mean' | 'top80' | 'recent3' | 'max';
};

export type ExportColumn = {
    header: string;
    value: (ctx: ExportContext) => number | string | '';
    /** External keys this column reads, reported as "unmapped" when absent from the synced data. */
    externalKey?: string;
};

export type SummaryCard = {
    key: string;
    label: string;
    metric: string;
    pick: 'max' | 'min';
    accent: 'brand' | 'info' | 'violet' | 'warn';
    icon: 'trophy' | 'bolt' | 'rocket' | 'shield' | 'arrow-up';
};

export type RpTarget = { key: string; label: string; metric: string; target: number };

/** Candidates for one external value: the first key present wins. Reported as unmapped when none match. */
export type ExternalKeyMap = Record<string, { source: keyof ExternalStats; candidates: readonly string[] }>;

export type SoftFlagContext = { activeSeconds?: number };

/** A tip for the drive team before a match, from scouting and pit data. */
export type StrategyHint = { tone: 'warn' | 'info'; text: string };
export type StrategyContext = {
    ourTeam: number;
    /** Our alliance, us included. */
    ours: readonly number[];
    opponents: readonly number[];
    aggs: Record<number, TeamAggregate | null | undefined>;
    pits: Record<number, Answers | null | undefined>;
};

export type GameConfig<A extends Answers = Answers, D extends Derived = Derived> = {
    year: number;
    name: string;
    formVersion: string;
    matchForm: FormDefinition;
    pitForm: FormDefinition;
    answersSchema: ZodType<A, ZodTypeDef, unknown>;
    pitSchema: ZodType<Answers, ZodTypeDef, unknown>;
    defaultAnswers: A;
    defaultPit: Answers;
    /** Ids that must be answered explicitly before submit (no default). */
    requiredAnswers: readonly string[];
    /** Id of the "robot did not show" checkbox; when true the form short-circuits. */
    noShowId: string;
    computeDerived: (answers: A) => D;
    metrics: readonly Metric[];
    /** Derived key used for match prediction, SPR and "contributed points". */
    predictionMetric: string;
    summaryCards: readonly SummaryCard[];
    rpTargets: readonly RpTarget[];
    /** Official alliance points comparable to the sum of predictionMetric over the 3 robots (e.g. total - fouls). */
    officialScore: (breakdown: Record<string, unknown>) => number | null;
    exportColumns: readonly ExportColumn[];
    /** Optional extra columns a picklist tool can ingest as plain metrics (`?extended=1`). */
    extendedExportColumns?: readonly ExportColumn[];
    external: ExternalKeyMap;
    softFlags: (answers: A, derived: D, ctx: SoftFlagContext) => string[];
    /** Optional pre-match tips for the drive team (match page). */
    strategyHints?: (ctx: StrategyContext) => StrategyHint[];
    matchSeconds: { auto: number; teleop: number };
    /** Simulated per-team profile for demo mode (see lib/demo). */
    simulate: (profile: SimProfile, rng: () => number) => A;
};

export type SimProfile = {
    /** 0..1 relative strength of the team in the event (from EPA/OPR rank). */
    strength: number;
    /** Expected prediction-metric points per match. */
    expectedPoints: number;
};
