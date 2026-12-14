'use client';

import { useEffect, useMemo, useState } from 'react';
import clsx from 'clsx';
import { ArrowDownIcon, ArrowUpIcon, ExclamationTriangleIcon, LightBulbIcon, PlayCircleIcon } from '@heroicons/react/24/outline';
import { gameForYear } from '@/game';
import type { ExternalStats, TeamAggregate } from '@/game/types';
import { readExternal } from '@/game/external-lookup';
import { PageHeader, PageBody } from '@/app/ui/primitives/page-header';
import { Card, CardLabel } from '@/app/ui/primitives/card';
import { Tag } from '@/app/ui/primitives/pill';
import { SkeletonCards } from '@/app/ui/primitives/skeleton';
import { Meter } from './meter';
import { PredictionCard, PhaseMatchup } from './match-prediction';
import { MatchRobots, reliabilityFlags, type TeamNote } from './match-robots';
import { TeamChip } from '@/app/ui/scout/team-chip';
import { api, ApiError } from '@/app/lib/client-api';
import { useSession } from '@/app/lib/auth/use-session';
import type { ExternalPrediction, MatchPrediction } from '@/app/lib/analytics/prediction';
import { fmtNum, fmtPct, fmtTime, fmtUntil } from '@/app/lib/format';
import { matchLabel, type Alliance, type EventSummary, type Match, type PitReport } from '@/app/lib/types';

export type MatchData = {
    event: EventSummary; match: Match; prediction: MatchPrediction; externalPrediction: ExternalPrediction | null;
    aggregates: Record<number, TeamAggregate | null>; pits: Record<number, PitReport | null>; external: Record<number, ExternalStats>;
    teamNames: Record<number, string | null>; notes: Record<number, TeamNote[]>;
};

export function MatchPreview({ matchKey, embedded }: { matchKey: string; embedded?: boolean }) {
    const [data, setData] = useState<MatchData | null>(null);
    const [error, setError] = useState<string | null>(null);
    useEffect(() => { setData(null); api<MatchData>(`/api/analytics/match?key=${encodeURIComponent(matchKey)}`).then(setData).catch(e => setError(e instanceof ApiError ? e.message : 'Could not load')); }, [matchKey]);
    const body = (
        <>
            {error && <div role="alert" className="rounded-xl border border-danger/30 bg-danger/[0.07] px-4 py-3 text-sm text-red-400">{error}</div>}
            {!data && !error && <SkeletonCards count={2} className="grid-cols-1" />}
            {data && <MatchPreviewBody data={data} />}
        </>
    );
    if (embedded) return body;
    const when = data?.match.predictedTime ?? data?.match.scheduledTime;
    const video = data?.match.videos?.find(v => v.type === 'youtube');
    return (
        <div className="flex flex-col h-full">
            <PageHeader title={data ? `${matchLabel(data.match)}${when ? ` · ${fmtTime(when, data.event.timezone)}` : ''}` : 'Match'} back={{ href: '/matches', label: 'Matches' }} loading={!data && !error}
                menuItems={video ? [{ label: 'Watch match video', icon: PlayCircleIcon, onSelect: () => window.open(`https://www.youtube.com/watch?v=${video.key}`, '_blank', 'noopener') }] : undefined} />
            <PageBody><div className="max-w-6xl w-full mx-auto space-y-4">{body}</div></PageBody>
        </div>
    );
}

/**
 * The first thing on the page: before a match, our win chance from both models and the expected score;
 * after it, the result and what we predicted. Not our match: red's chance.
 */
function MatchSummary({ m, prediction, external, ourSide, timezone }: { m: Match; prediction: MatchPrediction; external: ExternalPrediction | null; ourSide: Alliance | null; timezone?: string | null }) {
    const played = m.redScore !== null && m.blueScore !== null;
    const focus: Alliance = ourSide ?? 'red';
    const other: Alliance = focus === 'red' ? 'blue' : 'red';
    const chance = (pRed: number) => (focus === 'red' ? pRed : 1 - pRed);
    const p = chance(prediction.pRed);
    const ep = external ? chance(external.pRed) : null;
    const when = m.predictedTime ?? m.scheduledTime;
    const score = (a: Alliance) => (a === 'red' ? m.redScore : m.blueScore) ?? 0;
    const won = played && score(focus) > score(other), tied = played && score(focus) === score(other);
    const who = ourSide ? 'Us' : 'Red';
    const sideCls = (a: Alliance) => (a === 'red' ? 'text-danger' : 'text-info');
    return (
        <Card className="p-4 sm:p-5" as="section" aria-label="Match summary" data-testid="match-summary">
            <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
                <div className="min-w-0">
                    <div className="text-[11px] uppercase tracking-wider font-semibold text-fg-muted">
                        {played ? 'Result' : when ? `${fmtTime(when, timezone)} · ${fmtUntil(when)}` : 'Not scheduled yet'}
                    </div>
                    {played ? (
                        <div className="mt-1 flex items-baseline gap-3">
                            <span className={clsx('font-display text-3xl sm:text-4xl font-extrabold tracking-tight', !ourSide ? 'text-fg' : won ? 'text-brand' : tied ? 'text-warn' : 'text-danger')} data-testid="match-result">
                                {ourSide ? (won ? 'Won' : tied ? 'Tie' : 'Lost') : score('red') > score('blue') ? 'Red won' : score('red') < score('blue') ? 'Blue won' : 'Tie'}
                            </span>
                            <span className="font-display text-2xl font-bold tabular-nums"><span className={sideCls(focus)}>{score(focus)}</span><span className="text-fg-subtle"> – </span><span className={sideCls(other)}>{score(other)}</span></span>
                        </div>
                    ) : (
                        <div className="mt-1 flex items-baseline gap-3">
                            <span className={clsx('font-display text-4xl sm:text-5xl font-extrabold tabular-nums tracking-tight', !ourSide ? sideCls(focus) : p >= 0.5 ? 'text-brand' : 'text-danger')} data-testid="match-win-chance">{fmtPct(p)}</span>
                            <span className="text-sm text-fg-muted">{ourSide ? 'chance we win' : 'chance red wins'}</span>
                        </div>
                    )}
                </div>
                <dl className="grid grid-cols-2 gap-x-6 gap-y-1 text-sm">
                    <dt className="text-fg-muted">{played ? 'Predicted' : 'Expected score'}</dt>
                    <dd className="text-right font-semibold tabular-nums">
                        {played ? `${who} ${fmtPct(p)}` : <><span className={sideCls(focus)}>{fmtNum(prediction[focus].mean, 0)}</span><span className="text-fg-subtle"> – </span><span className={sideCls(other)}>{fmtNum(prediction[other].mean, 0)}</span></>}
                    </dd>
                    {ep !== null && <><dt className="text-fg-muted">EPA + xP model</dt><dd className="text-right font-semibold tabular-nums">{who} {fmtPct(ep)}</dd></>}
                </dl>
            </div>
            {!played && (
                <div className="mt-3 h-2 rounded-full bg-surface-3 overflow-hidden" role="meter" aria-label={ourSide ? 'Our win chance' : 'Red win chance'} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(p * 100)}>
                    <div className={clsx('h-full rounded-full', !ourSide ? 'bg-danger' : p >= 0.5 ? 'bg-brand' : 'bg-danger')} style={{ width: `${p * 100}%` }} />
                </div>
            )}
        </Card>
    );
}

export function MatchPreviewBody({ data }: { data: MatchData }) {
    const { session } = useSession();
    const ourTeam = session?.ourTeam ?? 2630;
    const game = useMemo(() => gameForYear(data.event.year), [data.event.year]);
    const m = data.match;
    const played = m.redScore !== null && m.blueScore !== null;
    const ourSide: Alliance | null = m.redTeams.includes(ourTeam) ? 'red' : m.blueTeams.includes(ourTeam) ? 'blue' : null;
    const order: Alliance[] = ourSide === 'blue' ? ['blue', 'red'] : ['red', 'blue'];
    const teamsOf = (side: Alliance) => (side === 'red' ? m.redTeams : m.blueTeams);
    const has = (k: string) => game.metrics.some(x => x.key === k);
    const ext = (t: number, k: string) => { const spec = game.external[k]; return spec ? readExternal(data.external[t] ?? {}, spec) : undefined; };
    const pits = Object.fromEntries(Object.entries(data.pits).map(([t, p]) => [t, p?.data])) as Record<number, Record<string, unknown> | undefined>;
    const reportCount = [...m.redTeams, ...m.blueTeams].reduce((a, t) => a + (data.aggregates[t]?.metrics[game.predictionMetric]?.n ?? 0), 0);
    const hints = ourSide && game.strategyHints
        ? game.strategyHints({ ourTeam, ours: teamsOf(ourSide), opponents: teamsOf(ourSide === 'red' ? 'blue' : 'red'), aggs: data.aggregates, pits })
        : [];
    const stat = (t: number, k: string) => { const s = data.aggregates[t]?.metrics[k]; return s && s.n > 0 ? s : undefined; };
    const th = 'px-2 text-right whitespace-nowrap';

    // Columns with no value for any of the six robots are dropped (e.g. EPA before Statbotics has data).
    const all6 = [...m.redTeams, ...m.blueTeams];
    const anyStat = (k: string) => all6.some(t => stat(t, k));
    const showEpa = all6.some(t => ext(t, 'epaTotal') !== undefined);
    const showXp = all6.some(t => ext(t, 'xpTotal') !== undefined);

    return (
        <>
            <MatchSummary m={m} prediction={data.prediction} external={data.externalPrediction} ourSide={ourSide} timezone={data.event.timezone} />
            {order.map(side => {
                const teams = teamsOf(side);
                const pred = data.prediction[side];
                const p = side === 'red' ? data.prediction.pRed : 1 - data.prediction.pRed;
                const ep = data.externalPrediction;
                const extP = ep ? (side === 'red' ? ep.pRed : 1 - ep.pRed) : null;
                const score = side === 'red' ? m.redScore : m.blueScore;
                return (
                    <section key={side} aria-label={`${side === 'red' ? 'Red' : 'Blue'} alliance`} className={clsx('rounded-2xl border bg-surface overflow-hidden', side === 'red' ? 'border-danger/25' : 'border-info/25')}>
                        <div className={clsx('px-4 py-3 flex items-center justify-between gap-3', side === 'red' ? 'bg-danger/[0.07]' : 'bg-info/[0.07]')}>
                            <div className="min-w-0">
                                <h2 className={clsx('text-[11px] uppercase tracking-wider font-semibold', side === 'red' ? 'text-danger' : 'text-info')}>{side} alliance {ourSide === side && <Tag tone="brand" className="ml-1">Us</Tag>}</h2>
                                <div className="mt-1 flex items-baseline gap-2">
                                    <span className="font-display text-[28px] sm:text-[34px] font-extrabold tabular-nums tracking-tight leading-none">{played ? score : fmtNum(pred.mean, 0)}</span>
                                    <span className="text-xs sm:text-sm text-fg-muted">{played ? `actual · predicted ${fmtNum(pred.mean, 0)}` : `predicted ± ${fmtNum(pred.sd, 0)}`}</span>
                                </div>
                            </div>
                            <div className="flex items-end gap-4 sm:gap-5 text-right shrink-0">
                                {extP !== null && (
                                    <div className="hidden sm:block">
                                        <div className="text-[11px] tracking-wider font-semibold text-fg-muted">EPA + xP</div>
                                        <div className="font-display text-lg font-bold tabular-nums text-fg-muted">{fmtPct(extP)}</div>
                                    </div>
                                )}
                                <div>
                                    <div className="text-[11px] uppercase tracking-wider font-semibold text-fg-muted">{played ? 'Predicted' : 'Win chance'}</div>
                                    <div className={clsx('font-display text-xl sm:text-2xl font-extrabold tabular-nums', played || p < 0.5 ? 'text-fg-muted' : ourSide === side ? 'text-brand' : ourSide ? 'text-danger' : side === 'red' ? 'text-danger' : 'text-info')}>{fmtPct(p)}</div>
                                </div>
                            </div>
                        </div>
                        <div className="h-1.5 bg-surface-3"><div className={clsx('h-full', side === 'red' ? 'bg-danger' : 'bg-info')} style={{ width: `${p * 100}%` }} /></div>
                        <div className="relative">
                        <div className="overflow-x-auto overscroll-x-contain" tabIndex={0} aria-label={`${side} alliance stats, scroll sideways for more`}>
                            <table className="w-full min-w-[640px] text-sm">
                                <thead>
                                    <tr className="h-9 text-[11px] uppercase tracking-wider text-fg-muted">
                                        <th scope="col" className="px-3 text-left sticky left-0 z-10 bg-surface">Team</th>
                                        <th scope="col" className={th}>Pts</th>
                                        <th scope="col" className={th} title="Average of the last 3 matches">Last 3</th>
                                        {has('autoPoints') && <th scope="col" className={th}>Auto</th>}
                                        {has('teleopPoints') && <th scope="col" className={th}>Teleop</th>}
                                        {has('endgameClimbLevel') && <th scope="col" className={th}>Climb</th>}
                                        {has('didDefense') && <th scope="col" className={th}>Defense</th>}
                                        {has('didDelivery') && anyStat('didDelivery') && <th scope="col" className={th}>Delivery</th>}
                                        {showEpa && <th scope="col" className={th}>EPA</th>}
                                        {showXp && <th scope="col" className={clsx(th, 'normal-case')} title="match13 expected points">xP</th>}
                                        <th scope="col" className="px-3 text-right">Issues</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {teams.map(t => {
                                        const pts = stat(t, game.predictionMetric);
                                        const climbLvl = stat(t, 'endgameClimbLevel'), climbOk = stat(t, 'endgameClimbSuccess');
                                        const epa = ext(t, 'epaTotal'), xp = ext(t, 'xpTotal');
                                        const flags = reliabilityFlags(game, data.aggregates[t]);
                                        const bad = flags.filter(f => f.tone === 'danger');
                                        const trend = pts && pts.n >= 4 ? pts.recent3 - pts.mean : 0;
                                        const dash = <span className="text-fg-subtle">–</span>;
                                        return (
                                            <tr key={t} className="h-12 border-t border-line/[0.06]" data-testid="alliance-row" data-team={t}>
                                                <td className="px-3 sticky left-0 z-10 bg-surface shadow-[1px_0_0_rgb(var(--c-line)/0.06)]"><div className="flex items-center gap-2"><TeamChip team={t} alliance={side} ours={t === ourTeam} href={`/teams/${t}`} size="sm" /><span className="hidden md:inline text-xs text-fg-muted truncate max-w-[10rem]">{data.teamNames[t] ?? ''}</span></div></td>
                                                <td className="px-2 text-right tabular-nums font-semibold">{pts ? fmtNum(pts.mean, 0) : dash}</td>
                                                <td className="px-2 text-right tabular-nums">
                                                    {pts ? <span className="inline-flex items-center gap-0.5">{fmtNum(pts.recent3, 0)}
                                                        {trend >= 5 && <ArrowUpIcon className="w-3.5 h-3.5 text-brand" aria-label="trending up" />}
                                                        {trend <= -5 && <ArrowDownIcon className="w-3.5 h-3.5 text-danger" aria-label="trending down" />}</span> : dash}
                                                </td>
                                                {has('autoPoints') && <td className="px-2 text-right tabular-nums">{stat(t, 'autoPoints') ? fmtNum(stat(t, 'autoPoints')!.mean) : dash}</td>}
                                                {has('teleopPoints') && <td className="px-2 text-right tabular-nums">{stat(t, 'teleopPoints') ? fmtNum(stat(t, 'teleopPoints')!.mean) : dash}</td>}
                                                {has('endgameClimbLevel') && <td className="px-2 text-right tabular-nums whitespace-nowrap">{climbLvl && climbLvl.best > 0 ? `L${climbLvl.best}${climbOk ? ` · ${fmtPct(climbOk.mean)}` : ''}` : climbLvl ? 'none' : dash}</td>}
                                                {has('didDefense') && <td className="px-2 text-right tabular-nums">{stat(t, 'didDefense') ? fmtPct(stat(t, 'didDefense')!.mean) : dash}</td>}
                                                {has('didDelivery') && anyStat('didDelivery') && <td className="px-2 text-right tabular-nums">{stat(t, 'didDelivery') ? fmtPct(stat(t, 'didDelivery')!.mean) : dash}</td>}
                                                {showEpa && <td className="px-2 text-right tabular-nums text-fg-muted">{epa === undefined ? dash : fmtNum(epa)}</td>}
                                                {showXp && <td className="px-2 text-right tabular-nums text-fg-muted">{xp === undefined ? dash : fmtNum(xp)}</td>}
                                                <td className="px-3 text-right">
                                                    {bad.length > 0
                                                        ? <span className="inline-flex items-center gap-1 text-danger text-xs" title={bad.map(f => `${f.label} ${fmtPct(f.rate)}`).join(', ')}><ExclamationTriangleIcon className="w-4 h-4" aria-hidden="true" />{bad.length}<span className="sr-only"> serious issue{bad.length === 1 ? '' : 's'}: {bad.map(f => `${f.label} ${fmtPct(f.rate)}`).join(', ')}</span></span>
                                                        : flags.length > 0 ? <span className="text-xs text-warn" title={flags.map(f => `${f.label} ${fmtPct(f.rate)}`).join(', ')}>{flags.length} minor</span> : dash}
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                        {/* scroll hint: fades the cut-off edge on phones and tablets */}
                        <div className="pointer-events-none absolute right-0 inset-y-0 w-8 bg-gradient-to-l from-surface to-transparent lg:hidden" aria-hidden="true" />
                        </div>
                    </section>
                );
            })}
            <div className="grid lg:grid-cols-2 gap-4">
                <PredictionCard prediction={data.prediction} external={data.externalPrediction} ourSide={ourSide} reportCount={reportCount} />
                <PhaseMatchup game={game} red={m.redTeams} blue={m.blueTeams} aggregates={data.aggregates} extPhase={ext} ourSide={ourSide} />
            </div>
            {hints.length > 0 && (
                <Card className="p-4" data-testid="strategy-hints">
                    <CardLabel>Strategy</CardLabel>
                    <ul className="mt-2 space-y-2 text-sm">
                        {hints.map(h => (
                            <li key={h.text} className="flex gap-2">
                                {h.tone === 'warn' ? <ExclamationTriangleIcon className="w-4 h-4 mt-0.5 shrink-0 text-warn" /> : <LightBulbIcon className="w-4 h-4 mt-0.5 shrink-0 text-brand" />}
                                <span>{h.text}</span>
                            </li>
                        ))}
                    </ul>
                </Card>
            )}
            {game.rpTargets.length > 0 && (
                <div className="grid lg:grid-cols-2 gap-4">
                    {order.map(side => (
                        <Card key={side} className="p-4 space-y-3">
                            <CardLabel>{side} ranking points</CardLabel>
                            {game.rpTargets.map(rp => {
                                const sum = teamsOf(side).reduce((acc, t) => acc + (data.aggregates[t]?.metrics[rp.metric]?.mean ?? 0), 0);
                                return <Meter key={rp.key} label={rp.label} value={sum} target={rp.target} probability={data.prediction.rp[side][rp.key]} />;
                            })}
                        </Card>
                    ))}
                </div>
            )}
            <MatchRobots game={game} ourTeam={ourTeam} aggregates={data.aggregates} pits={pits} notes={data.notes ?? {}} teamNames={data.teamNames}
                teams={[...teamsOf(order[0]).filter(t => t === ourTeam), ...teamsOf(order[0]).filter(t => t !== ourTeam), ...teamsOf(order[1])]}
                sideOf={t => (m.redTeams.includes(t) ? 'red' : 'blue')} />
        </>
    );
}
