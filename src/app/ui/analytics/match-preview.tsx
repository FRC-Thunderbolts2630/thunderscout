'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import clsx from 'clsx';
import { PlayCircleIcon, ShieldExclamationIcon } from '@heroicons/react/24/outline';
import { gameForYear } from '@/game';
import type { ExternalStats, TeamAggregate } from '@/game/types';
import { readExternal } from '@/game/external-lookup';
import { PageHeader, PageBody } from '@/app/ui/primitives/page-header';
import { Card, CardLabel } from '@/app/ui/primitives/card';
import { Tag } from '@/app/ui/primitives/pill';
import { SkeletonCards } from '@/app/ui/primitives/skeleton';
import { Meter } from './meter';
import { TeamChip } from '@/app/ui/scout/team-chip';
import { api, ApiError } from '@/app/lib/client-api';
import { useSession } from '@/app/lib/auth/use-session';
import type { MatchPrediction } from '@/app/lib/analytics/prediction';
import { fmtNum, fmtPct, fmtTime } from '@/app/lib/format';
import { matchLabel, type Alliance, type EventSummary, type Match, type PitReport } from '@/app/lib/types';

export type MatchData = { event: EventSummary; match: Match; prediction: MatchPrediction; aggregates: Record<number, TeamAggregate | null>; pits: Record<number, PitReport | null>; external: Record<number, ExternalStats>; teamNames: Record<number, string | null> };

export function MatchPreview({ matchKey, embedded }: { matchKey: string; embedded?: boolean }) {
    const [data, setData] = useState<MatchData | null>(null);
    const [error, setError] = useState<string | null>(null);
    useEffect(() => { setData(null); api<MatchData>(`/api/analytics/match?key=${encodeURIComponent(matchKey)}`).then(setData).catch(e => setError(e instanceof ApiError ? e.message : 'Could not load')); }, [matchKey]);
    const body = (
        <>
            {error && <div role="alert" className="rounded-xl border border-danger/30 bg-danger/[0.07] px-4 py-3 text-sm text-red-400">{error}</div>}
            {!data && !error && <SkeletonCards count={2} className="grid-cols-1 lg:grid-cols-2" />}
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

export function MatchPreviewBody({ data }: { data: MatchData }) {
    const { session } = useSession();
    const ourTeam = session?.ourTeam ?? 2630;
    const game = useMemo(() => gameForYear(data.event.year), [data.event.year]);
    const m = data.match;
    const played = m.redScore !== null && m.blueScore !== null;
    const ourSide: Alliance | null = m.redTeams.includes(ourTeam) ? 'red' : m.blueTeams.includes(ourTeam) ? 'blue' : null;
    const order: Alliance[] = ourSide === 'blue' ? ['blue', 'red'] : ['red', 'blue'];
    const metricCols = ['autoFuelOnly', 'teleopFuelOnly', 'endgamePoints', 'didDefense'].filter(k => game.metrics.some(x => x.key === k));

    // Opponents' strongest scorer
    const oppTeams = ourSide ? (ourSide === 'red' ? m.blueTeams : m.redTeams) : [];
    const threat = oppTeams.map(t => ({ t, v: data.aggregates[t]?.metrics[game.predictionMetric]?.mean ?? 0 })).sort((a, b) => b.v - a.v)[0];

    return (
        <>
            <div className="grid lg:grid-cols-2 gap-4">
                {order.map(side => {
                    const teams = side === 'red' ? m.redTeams : m.blueTeams;
                    const pred = data.prediction[side];
                    const p = side === 'red' ? data.prediction.pRed : 1 - data.prediction.pRed;
                    const score = side === 'red' ? m.redScore : m.blueScore;
                    return (
                        <section key={side} aria-label={`${side === 'red' ? 'Red' : 'Blue'} alliance`} className={clsx('rounded-2xl border bg-surface overflow-hidden', side === 'red' ? 'border-danger/25' : 'border-info/25')}>
                            <div className={clsx('px-4 py-3 flex items-end justify-between gap-3', side === 'red' ? 'bg-danger/[0.07]' : 'bg-info/[0.07]')}>
                                <div>
                                    <div className={clsx('text-[11px] uppercase tracking-wider font-semibold', side === 'red' ? 'text-danger' : 'text-info')}>{side} alliance {ourSide === side && <Tag tone="brand" className="ml-1">Us</Tag>}</div>
                                    <div className="mt-1 flex items-baseline gap-2">
                                        <span className="font-display text-[34px] font-extrabold tabular-nums tracking-tight leading-none">{played ? score : fmtNum(pred.mean, 0)}</span>
                                        <span className="text-sm text-fg-muted">{played ? `actual · predicted ${fmtNum(pred.mean, 0)}` : `predicted ± ${fmtNum(pred.sd, 0)}`}</span>
                                    </div>
                                </div>
                                <div className="text-right">
                                    <div className="text-[11px] uppercase tracking-wider font-semibold text-fg-muted">Win chance</div>
                                    <div className={clsx('font-display text-2xl font-extrabold tabular-nums', p >= 0.5 ? 'text-brand' : 'text-fg-muted')}>{fmtPct(p)}</div>
                                </div>
                            </div>
                            <div className="h-1.5 bg-surface-3"><div className={clsx('h-full', side === 'red' ? 'bg-danger' : 'bg-info')} style={{ width: `${p * 100}%` }} /></div>
                            <table className="w-full text-sm">
                                <thead><tr className="h-9 text-[11px] uppercase tracking-wider text-fg-muted"><th className="px-3 text-left">Team</th><th className="px-2 text-right">Pts</th>{metricCols.map(k => <th key={k} className="px-2 text-right hidden sm:table-cell">{game.metrics.find(x => x.key === k)?.shortLabel ?? game.metrics.find(x => x.key === k)?.label}</th>)}<th className="px-2 text-right">EPA</th></tr></thead>
                                <tbody>
                                    {teams.map(t => {
                                        const a = data.aggregates[t];
                                        const epa = readExternal(data.external[t] ?? {}, game.external.epaTotal ?? { source: 'statbotics', candidates: ['epa_total'] });
                                        const pit = data.pits[t]?.data as Record<string, unknown> | undefined;
                                        return (
                                            <tr key={t} className="h-12 border-t border-line/[0.06]">
                                                <td className="px-3"><div className="flex items-center gap-2"><TeamChip team={t} alliance={side} ours={t === ourTeam} href={`/teams/${t}`} size="sm" /><span className="hidden md:inline text-xs text-fg-muted truncate max-w-[8rem]">{data.teamNames[t] ?? ''}</span>{threat?.t === t && threat.v > 0 && <Tag tone="warn"><ShieldExclamationIcon className="w-3 h-3 mr-0.5" />defend</Tag>}</div></td>
                                                <td className="px-2 text-right tabular-nums font-semibold">{a ? fmtNum(a.metrics[game.predictionMetric]?.mean, 0) : <span className="text-fg-subtle">–</span>}</td>
                                                {metricCols.map(k => { const met = game.metrics.find(x => x.key === k)!; const v = a?.metrics[k]?.mean; return <td key={k} className="px-2 text-right tabular-nums hidden sm:table-cell">{v === undefined || !a?.metrics[k]?.n ? '–' : met.format === 'pct' ? fmtPct(v) : fmtNum(v)}</td>; })}
                                                <td className="px-2 text-right tabular-nums text-fg-muted">{epa === undefined ? '–' : fmtNum(epa)}</td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                            <div className="px-3 pb-3 flex flex-wrap gap-1.5">
                                {teams.map(t => { const pit = data.pits[t]?.data as Record<string, unknown> | undefined; if (!pit) return null; return <span key={t} className="text-[11px] text-fg-muted"><span className="font-semibold text-fg">{t}</span> {[pit.shooterType && `${pit.shooterType}`, pit.canTrench && 'trench', pit.canBump && 'bump', Array.isArray(pit.climbLevels) && pit.climbLevels.length ? `climb ${(pit.climbLevels as string[]).join('/')}` : null, pit.preferredStart && `start ${pit.preferredStart}`].filter(Boolean).join(' · ')}</span>; })}
                            </div>
                        </section>
                    );
                })}
            </div>
            {game.rpTargets.length > 0 && (
                <div className="grid lg:grid-cols-2 gap-4">
                    {order.map(side => {
                        const teams = side === 'red' ? m.redTeams : m.blueTeams;
                        return (
                            <Card key={side} className="p-4 space-y-3">
                                <CardLabel>{side} ranking points</CardLabel>
                                {game.rpTargets.map(rp => {
                                    const sum = teams.reduce((acc, t) => acc + (data.aggregates[t]?.metrics[rp.metric]?.mean ?? 0), 0);
                                    return <Meter key={rp.key} label={rp.label} value={sum} target={rp.target} probability={data.prediction.rp[side][rp.key]} />;
                                })}
                            </Card>
                        );
                    })}
                </div>
            )}
            {data.prediction.missing.length > 0 && <p className="text-xs text-fg-subtle">No scouting data yet for {data.prediction.missing.join(', ')}; the prediction uses the event median spread for them.</p>}
            {ourSide && (
                <Card className="p-4">
                    <CardLabel>Partners&apos; auto plans</CardLabel>
                    <ul className="mt-2 space-y-1.5 text-sm">
                        {(ourSide === 'red' ? m.redTeams : m.blueTeams).filter(t => t !== ourTeam).map(t => { const pit = data.pits[t]?.data as Record<string, unknown> | undefined; return <li key={t} className="flex gap-3"><Link href={`/teams/${t}`} className="font-display font-bold tabular-nums text-brand hover:underline">{t}</Link><span className="text-fg-muted">{pit?.autoRoutines ? String(pit.autoRoutines) : 'no pit notes yet'}{pit?.preferredStart ? ` · prefers ${pit.preferredStart}` : ''}</span></li>; })}
                    </ul>
                </Card>
            )}
        </>
    );
}
