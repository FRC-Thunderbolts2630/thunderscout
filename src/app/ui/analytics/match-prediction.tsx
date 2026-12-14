'use client';

import clsx from 'clsx';
import { InformationCircleIcon } from '@heroicons/react/24/outline';
import type { GameConfig, TeamAggregate } from '@/game/types';
import type { ExternalPrediction, MatchPrediction } from '@/app/lib/analytics/prediction';
import { Card, CardLabel } from '@/app/ui/primitives/card';
import { Tag } from '@/app/ui/primitives/pill';
import { fmtNum, fmtPct } from '@/app/lib/format';
import type { Alliance } from '@/app/lib/types';

const SCOUTING_HELP = 'Each robot\'s average contributed points from our scouting, with its match-to-match spread, summed per alliance; win chance is the chance red\'s total beats blue\'s (normal curve). Robots with no reports count as the event median.';
const EXTERNAL_HELP = 'Same model on public ratings: each robot is the average of its Statbotics EPA and match13 xP, with the spread match13 measures. Good early in an event, before we have many reports.';

/** One row: red total vs blue total and the win bar. */
function PredictionRow({ testId, title, help, red, blue, pRed, ourSide, footnote }: {
    testId: string; title: string; help: string; red: number; blue: number; pRed: number; ourSide: Alliance | null; footnote: string;
}) {
    const ourP = ourSide === 'blue' ? 1 - pRed : pRed;
    return (
        <div data-testid={testId}>
            <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-sm font-semibold">
                    {title}
                    <span title={help} aria-label={help} role="img"><InformationCircleIcon className="w-4 h-4 text-fg-subtle" /></span>
                </span>
                <span className="text-sm tabular-nums">
                    <span className="text-danger font-semibold">{fmtNum(red, 0)}</span>
                    <span className="text-fg-subtle"> – </span>
                    <span className="text-info font-semibold">{fmtNum(blue, 0)}</span>
                    <Tag tone={ourSide ? (ourP >= 0.5 ? 'brand' : 'danger') : 'muted'} className="ml-2">
                        {ourSide ? `Us ${fmtPct(ourP)}` : `Red ${fmtPct(pRed)}`}
                    </Tag>
                </span>
            </div>
            <div className="mt-1.5 h-2 rounded-full bg-info/70 overflow-hidden" role="meter" aria-label={`${title}: red win chance`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pRed * 100)}>
                <div className="h-full bg-danger" style={{ width: `${pRed * 100}%` }} />
            </div>
            <p className="mt-1 text-[11px] text-fg-subtle">{footnote}</p>
        </div>
    );
}

export function PredictionCard({ prediction, external, ourSide, reportCount }: { prediction: MatchPrediction; external: ExternalPrediction | null; ourSide: Alliance | null; reportCount: number }) {
    const ext = external;
    return (
        <Card className="p-4 space-y-4">
            <CardLabel>Win prediction</CardLabel>
            <PredictionRow testId="prediction-scouting" title="Our scouting" help={SCOUTING_HELP} red={prediction.red.mean} blue={prediction.blue.mean} pRed={prediction.pRed} ourSide={ourSide}
                footnote={`Based on ${reportCount} report${reportCount === 1 ? '' : 's'}${prediction.missing.length ? ` · no reports yet for ${prediction.missing.join(', ')}` : ''}`} />
            {ext ? (
                <PredictionRow testId="prediction-external" title="EPA + xP" help={EXTERNAL_HELP} red={ext.red.mean} blue={ext.blue.mean} pRed={ext.pRed} ourSide={ourSide}
                    footnote={`EPA for ${ext.sources.epa} of 6 robots · xP for ${ext.sources.xp} of 6${ext.missing.length ? ` · no rating for ${ext.missing.join(', ')}` : ''}`} />
            ) : (
                <div data-testid="prediction-external">
                    <span className="text-sm font-semibold">EPA + xP</span>
                    <p className="mt-1 text-sm text-fg-muted">No Statbotics EPA or match13 xP for these teams yet. Sync the event to get them.</p>
                </div>
            )}
        </Card>
    );
}

const PHASES = [
    { key: 'autoPoints', label: 'Auto', ext: 'xpAuto' },
    { key: 'teleopPoints', label: 'Teleop', ext: 'xpTeleop' },
    { key: 'endgamePoints', label: 'Endgame', ext: 'xpEndgame' },
] as const;

/** Red vs blue per phase, from scouting means; match13's phase split underneath when synced. */
export function PhaseMatchup({ game, red, blue, aggregates, extPhase, ourSide }: {
    game: GameConfig<any, any>; red: number[]; blue: number[]; aggregates: Record<number, TeamAggregate | null>;
    extPhase: (team: number, key: string) => number | undefined; ourSide: Alliance | null;
}) {
    const phases = PHASES.filter(p => game.metrics.some(m => m.key === p.key));
    if (!phases.length) return null;
    const sum = (teams: number[], key: string) => teams.reduce((a, t) => a + (aggregates[t]?.metrics[key]?.mean ?? 0), 0);
    const extSum = (teams: number[], key: string) => { const vs = teams.map(t => extPhase(t, key)); return vs.some(v => v !== undefined) ? vs.reduce<number>((a, v) => a + (v ?? 0), 0) : undefined; };
    return (
        <Card className="p-4" data-testid="phase-matchup">
            <CardLabel>Phase matchup</CardLabel>
            <div className="mt-3 space-y-3">
                {phases.map(p => {
                    const r = sum(red, p.key), b = sum(blue, p.key);
                    const er = extSum(red, p.ext), eb = extSum(blue, p.ext);
                    const lead: Alliance | null = Math.abs(r - b) < 0.5 ? null : r > b ? 'red' : 'blue';
                    const share = r + b > 0 ? r / (r + b) : 0.5;
                    return (
                        <div key={p.key}>
                            <div className="flex items-center justify-between gap-2 text-sm">
                                <span className="font-semibold">{p.label}</span>
                                <span className="tabular-nums">
                                    <span className={clsx('font-semibold', lead === 'red' ? 'text-danger' : 'text-fg-muted')}>{fmtNum(r, 0)}</span>
                                    <span className="text-fg-subtle"> – </span>
                                    <span className={clsx('font-semibold', lead === 'blue' ? 'text-info' : 'text-fg-muted')}>{fmtNum(b, 0)}</span>
                                    {lead && ourSide && <Tag tone={lead === ourSide ? 'brand' : 'danger'} className="ml-2">{lead === ourSide ? 'We lead' : 'They lead'}</Tag>}
                                </span>
                            </div>
                            <div className="mt-1.5 h-2 rounded-full bg-info/70 overflow-hidden"><div className="h-full bg-danger" style={{ width: `${share * 100}%` }} /></div>
                            {er !== undefined && eb !== undefined && <p className="mt-1 text-[11px] text-fg-subtle tabular-nums">xP {fmtNum(er, 0)} – {fmtNum(eb, 0)}</p>}
                        </div>
                    );
                })}
            </div>
        </Card>
    );
}
