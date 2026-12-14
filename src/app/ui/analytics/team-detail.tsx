'use client';

import { useEffect, useMemo, useState } from 'react';
import clsx from 'clsx';
import { ArrowTopRightOnSquareIcon, UsersIcon } from '@heroicons/react/24/outline';
import { gameForYear } from '@/game';
import type { ExternalStats, TeamAggregate } from '@/game/types';
import { readExternal } from '@/game/external-lookup';
import { PageHeader, PageBody } from '@/app/ui/primitives/page-header';
import { Card, CardLabel } from '@/app/ui/primitives/card';
import { Pill, Tag } from '@/app/ui/primitives/pill';
import { SegmentedControl } from '@/app/ui/primitives/segmented-control';
import { SkeletonCards } from '@/app/ui/primitives/skeleton';
import { EmptyState } from '@/app/ui/primitives/empty-state';
import { Dialog } from '@/app/ui/primitives/dialog';
import { StatTile } from './stat-tile';
import { BarStrip } from './bar-strip';
import { api, ApiError } from '@/app/lib/client-api';
import { fmtNum, fmtPct, fmtInt, fmtRelative } from '@/app/lib/format';
import { matchLabel, type EventSummary, type Match, type MatchReport, type PitReport } from '@/app/lib/types';
import { useSession } from '@/app/lib/auth/use-session';
import { TeamChip } from '@/app/ui/scout/team-chip';
import { pickStat, statModeShort } from '@/app/lib/analytics/aggregate';
import { StatModeControl, useStatMode } from './stat-mode';

type Data = { event: EventSummary; team: { number: number; nickname: string | null }; aggregate: TeamAggregate | null; reports: MatchReport[]; pit: PitReport | null; external: ExternalStats; matches: Match[] };
type Tab = 'matches' | 'pit' | 'notes' | 'photos';

export function TeamDetail({ team }: { team: number }) {
    const { session } = useSession();
    const [mode, setMode] = useStatMode();
    const [data, setData] = useState<Data | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [tab, setTab] = useState<Tab>('matches');
    const [open, setOpen] = useState<MatchReport | null>(null);
    useEffect(() => { api<Data>(`/api/analytics/team?team=${team}`).then(setData).catch(e => setError(e instanceof ApiError ? e.message : 'Could not load')); }, [team]);
    const game = useMemo(() => (data ? gameForYear(data.event.year) : null), [data]);
    const ordinalOf = useMemo(() => new Map((data?.matches ?? []).map(m => [m.key, m])), [data]);
    const agg = data?.aggregate;

    const links = [
        { label: 'The Blue Alliance', href: `https://www.thebluealliance.com/team/${team}` },
        { label: 'Statbotics', href: `https://www.statbotics.io/team/${team}` },
        { label: 'Match13', href: `https://www.match13.com/team/${team}${data ? `?year=${data.event.year}` : ''}` },
    ];
    const title = <span className="flex items-center gap-2"><span className="font-display font-extrabold tabular-nums">{team}</span>{data?.team.nickname && <span className="text-fg-muted font-normal truncate">{data.team.nickname}</span>}</span>;
    const rank = data && game ? readExternal(data.external, game.external.rank ?? { source: 'rankings', candidates: ['rank'] }) : undefined;
    const epa = data && game ? readExternal(data.external, game.external.epaTotal ?? { source: 'statbotics', candidates: ['epa_total'] }) : undefined;
    const xp = data && game ? readExternal(data.external, game.external.xpTotal ?? { source: 'match13', candidates: ['xp'] }) : undefined;
    const rec = (data?.external.rankings as { record?: { wins: number; losses: number; ties: number } } | undefined)?.record;

    const tiles = game && agg ? [
        ...game.summaryCards.map(c => ({ key: c.metric, label: game.metrics.find(m => m.key === c.metric)?.label ?? c.metric, s: agg.metrics[c.metric], accent: c.accent as 'brand' | 'info' | 'violet' | 'warn', fmt: fmtNum })),
        { key: 'didDefense', label: 'Played defense', s: agg.metrics.didDefense, accent: 'none' as const, fmt: fmtPct },
        { key: 'consistency', label: 'Consistency', s: undefined, accent: 'none' as const, fmt: fmtPct, value: agg.consistency },
    ] : [];

    const series = useMemo(() => {
        if (!data || !game || !agg) return null;
        const pm = agg.metrics[game.predictionMetric];
        const labels = pm.series.map(s => { const m = ordinalOf.get(s.matchKey); return m ? matchLabel(m) : s.matchKey; });
        const parts = ['autoPoints', 'teleopPoints', 'endgamePoints'].filter(k => agg.metrics[k]);
        const colors = ['rgb(var(--c-info))', 'rgb(var(--c-brand))', 'rgb(167 139 250)'];
        return {
            labels,
            series: parts.map((k, i) => ({ key: k, label: game.metrics.find(m => m.key === k)?.label ?? k, color: colors[i], values: pm.series.map(s => agg.metrics[k].series.find(x => x.matchKey === s.matchKey)?.value ?? 0) })),
            keys: pm.series.map(s => s.matchKey),
        };
    }, [data, game, agg, ordinalOf]);

    return (
        <div className="flex flex-col h-full">
            <PageHeader title={title} back={{ href: '/teams', label: 'Teams' }}
                status={<span className="hidden sm:flex items-center gap-1.5">{rank !== undefined && <Pill tone="muted">Rank {rank}</Pill>}{rec && <Pill tone="muted">{rec.wins}-{rec.losses}-{rec.ties}</Pill>}{xp !== undefined && <Pill tone="muted" title="match13 expected points">xP {fmtNum(xp)}</Pill>}{team === session?.ourTeam && <Tag tone="brand">Us</Tag>}</span>}
                menuItems={links.map(l => ({ label: l.label, icon: ArrowTopRightOnSquareIcon, onSelect: () => window.open(l.href, '_blank', 'noopener') }))} />
            <PageBody>
                <div className="max-w-6xl w-full mx-auto space-y-4">
                    {error && <div role="alert" className="rounded-xl border border-danger/30 bg-danger/[0.07] px-4 py-3 text-sm text-red-400">{error}</div>}
                    {!data && !error && <SkeletonCards count={6} className="grid-cols-2 sm:grid-cols-3 lg:grid-cols-6" />}
                    {data && game && (
                        <>
                            {!agg && <div className="rounded-xl border border-info/30 bg-info/[0.07] px-4 py-2.5 text-sm">No match reports for {team} yet{epa !== undefined ? ` · EPA ${fmtNum(epa)}` : ''}{xp !== undefined ? ` · xP ${fmtNum(xp)}` : ''}.</div>}
                            {agg && <div className="flex justify-end -mb-1"><StatModeControl value={mode} onChange={setMode} /></div>}
                            {agg && (
                                <div className="flex sm:grid sm:grid-cols-3 lg:grid-cols-6 gap-2.5 overflow-x-auto snap-x no-scrollbar -mx-4 px-4 sm:mx-0 sm:px-0">
                                    {tiles.map(t => (
                                        <StatTile key={t.key} label={t.label} accent={t.accent} className="shrink-0 w-[44%] min-w-[150px] sm:w-auto snap-start"
                                            value={t.fmt('value' in t ? (t as { value: number }).value : pickStat(t.s, mode))}
                                            spark={t.s?.series.map(x => x.value)} sub={t.s && t.s.n ? `${statModeShort(mode)} · ${t.s.n} match${t.s.n === 1 ? '' : 'es'}` : undefined} />
                                    ))}
                                </div>
                            )}
                            <SegmentedControl label="Section" value={tab} onChange={setTab} options={[
                                { value: 'matches', label: 'Matches', count: data.reports.length }, { value: 'pit', label: 'Pit' }, { value: 'notes', label: 'Notes', count: data.reports.filter(r => String(r.data.notes ?? '').trim()).length }, { value: 'photos', label: 'Photos', count: data.pit?.photos.length ?? 0 },
                            ]} />
                            {tab === 'matches' && (
                                <div className="grid lg:grid-cols-[1fr_1.2fr] gap-4">
                                    <Card className="p-4">
                                        <CardLabel>Points per match</CardLabel>
                                        {series && series.labels.length > 0 ? <div className="mt-3"><BarStrip series={series.series} labels={series.labels} onBarClick={i => setOpen(data.reports.find(r => r.matchKey === series.keys[i]) ?? null)} /></div> : <p className="mt-2 text-sm text-fg-muted">No reports yet.</p>}
                                    </Card>
                                    <Card className="overflow-hidden">
                                        <table className="w-full text-sm">
                                            <thead><tr className="h-10 bg-surface-2 text-[11px] uppercase tracking-wider text-fg-muted"><th className="px-3 text-left">Match</th><th className="px-2 text-right">Auto</th><th className="px-2 text-right">Tele</th><th className="px-2 text-right">Climb</th><th className="px-2 text-right">Total</th><th className="px-2 text-left hidden sm:table-cell">Scouter</th><th className="px-2" /></tr></thead>
                                            <tbody>
                                                {data.reports.map(r => (
                                                    <tr key={r.id} onClick={() => setOpen(r)} className="h-11 border-t border-line/[0.06] cursor-pointer hover:bg-white/[0.025]" data-testid="report-row" data-match={r.matchKey}>
                                                        <td className="px-3 font-semibold">{ordinalOf.get(r.matchKey) ? matchLabel(ordinalOf.get(r.matchKey)!) : r.matchKey}</td>
                                                        <td className="px-2 text-right tabular-nums">{fmtInt(r.derived.autoPoints)}</td>
                                                        <td className="px-2 text-right tabular-nums">{fmtInt(r.derived.teleopPoints)}</td>
                                                        <td className="px-2 text-right tabular-nums">{fmtInt(r.derived.endgamePoints)}</td>
                                                        <td className="px-2 text-right tabular-nums font-semibold">{fmtInt(r.derived[game.predictionMetric])}</td>
                                                        <td className="px-2 text-fg-muted truncate max-w-[8rem] hidden sm:table-cell">{r.scouterName}</td>
                                                        <td className="px-2 text-right">{r.status === 'flagged' && <Tag tone="warn">flag</Tag>}{r.derived.didNotShowUp ? <Tag tone="danger">NS</Tag> : null}</td>
                                                    </tr>
                                                ))}
                                                {data.reports.length === 0 && <tr><td colSpan={7} className="px-4 py-6 text-center text-fg-muted">No reports yet.</td></tr>}
                                            </tbody>
                                        </table>
                                    </Card>
                                </div>
                            )}
                            {tab === 'pit' && <PitCard pit={data.pit} />}
                            {tab === 'notes' && (
                                <Card className="divide-y divide-line/[0.06]">
                                    {data.reports.filter(r => String(r.data.notes ?? '').trim()).reverse().map(r => (
                                        <div key={r.id} className="px-4 py-3 text-sm">
                                            <div className="flex items-center gap-2 text-xs text-fg-muted"><span className="font-semibold text-fg">{ordinalOf.get(r.matchKey) ? matchLabel(ordinalOf.get(r.matchKey)!) : r.matchKey}</span><span>{r.scouterName}</span><span>{fmtRelative(r.receivedAt)}</span></div>
                                            <p className="mt-1">{String(r.data.notes)}</p>
                                        </div>
                                    ))}
                                    {!data.reports.some(r => String(r.data.notes ?? '').trim()) && <p className="px-4 py-6 text-center text-sm text-fg-muted">No notes yet.</p>}
                                    {data.pit?.data.notes ? <div className="px-4 py-3 text-sm"><div className="text-xs text-fg-muted">Pit · {data.pit.scouterName}</div><p className="mt-1">{String(data.pit.data.notes)}</p></div> : null}
                                </Card>
                            )}
                            {tab === 'photos' && (
                                data.pit?.photos.length ? <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">{data.pit.photos.map(p => <img key={p} src={`/api/photos/${p}`} alt={`Team ${team} robot`} className="aspect-square w-full object-cover rounded-2xl bg-surface-3" />)}</div>
                                    : <EmptyState compact icon={UsersIcon} title="No photos" description="Pit scouts can add up to four photos." />
                            )}
                        </>
                    )}
                </div>
            </PageBody>
            {open && game && <ReportDialog report={open} game={game} label={ordinalOf.get(open.matchKey) ? matchLabel(ordinalOf.get(open.matchKey)!) : open.matchKey} onClose={() => setOpen(null)} />}
        </div>
    );
}

export function PitCard({ pit }: { pit: PitReport | null }) {
    if (!pit) return <EmptyState compact icon={UsersIcon} title="No pit report" description="Pit scouting fills this in." />;
    const d = pit.data as Record<string, unknown>;
    const yes = (k: string) => d[k] === true;
    const chips: { label: string; tone: 'brand' | 'info' | 'muted' | 'warn' | 'danger' | 'violet' }[] = [];
    if (d.shooterType) chips.push({ label: String(d.shooterType) + ' shooter', tone: 'brand' });
    if (yes('canTrench')) chips.push({ label: 'Trench', tone: 'info' });
    if (yes('canBump')) chips.push({ label: 'Bump', tone: 'info' });
    if (Array.isArray(d.climbLevels) && d.climbLevels.length) chips.push({ label: `Climb ${(d.climbLevels as string[]).map(l => l.toUpperCase()).join('/')}`, tone: 'violet' });
    if (yes('autoClimbCapable')) chips.push({ label: 'Auto climb', tone: 'violet' });
    if (typeof d.hopperSize === 'number') chips.push({ label: `Hopper ${d.hopperSize}/5`, tone: 'muted' });
    if (d.driveTrain) chips.push({ label: String(d.driveTrain), tone: 'muted' });
    if (yes('minorIssue')) chips.push({ label: 'Minor issue', tone: 'warn' });
    if (yes('majorIssue')) chips.push({ label: 'Major issue', tone: 'danger' });
    return (
        <Card className="p-4 space-y-3">
            <div className="flex flex-wrap gap-1.5">{chips.map(c => <Tag key={c.label} tone={c.tone}>{c.label}</Tag>)}</div>
            <dl className="grid sm:grid-cols-2 gap-x-6 gap-y-1.5 text-sm">
                {[['Preferred start', d.preferredStart], ['Auto routines', d.autoRoutines], ['Intake', d.intake], ['Weight', d.weightKg ? `${d.weightKg} kg` : undefined], ['Defense rating', d.defenseRating], ['Delivery rating', d.deliveryRating], ['Issue notes', d.issueNotes]].filter(([, v]) => v !== undefined && v !== '' && v !== null).map(([k, v]) => (
                    <div key={String(k)} className="flex justify-between gap-3 border-b border-line/[0.06] py-1"><dt className="text-fg-muted">{String(k)}</dt><dd className="font-medium text-right">{String(v)}</dd></div>
                ))}
            </dl>
            <p className="text-xs text-fg-subtle">By {pit.scouterName} · {fmtRelative(pit.updatedAt)}</p>
        </Card>
    );
}

export function ReportDialog({ report, game, label, onClose, actions }: { report: MatchReport; game: ReturnType<typeof gameForYear>; label: string; onClose: () => void; actions?: React.ReactNode }) {
    const els = game.matchForm.sections.flatMap(s => s.elements);
    const display = (id: string) => {
        const e = els.find(x => x.id === id); const v = report.data[id];
        if (!e) return String(v ?? '');
        if (e.type === 'segmented') return e.options.find(o => o.value === v)?.label ?? '—';
        if (e.type === 'checkbox') return v ? 'Yes' : 'No';
        return v === undefined || v === '' ? '—' : String(v);
    };
    return (
        <Dialog title={<span className="flex items-center gap-2">{label} <TeamChip team={report.teamNumber} alliance={report.alliance} size="sm" /></span>} description={`${report.scouterName} · ${fmtRelative(report.receivedAt)}${report.status === 'flagged' ? ` · flagged: ${report.flagReason ?? report.flags.join(', ')}` : ''}`} onClose={onClose} size="md" footer={actions}>
            <div className="grid grid-cols-3 gap-2 pb-3">
                {game.summaryCards.slice(0, 3).map(c => <div key={c.key} className="rounded-xl bg-surface px-3 py-2"><div className="text-[10px] uppercase tracking-wider text-fg-muted truncate">{game.metrics.find(m => m.key === c.metric)?.label}</div><div className="font-display text-xl font-extrabold tabular-nums">{fmtInt(report.derived[c.metric])}</div></div>)}
            </div>
            <ul className="divide-y divide-line/[0.06] pb-3">
                {els.filter(e => e.type !== 'photos' && report.data[e.id] !== undefined).map(e => <li key={e.id} className="flex items-center justify-between gap-4 py-2 text-sm"><span className="text-fg-muted">{e.label}</span><span className={clsx('font-semibold text-right', e.type === 'text' && 'font-normal max-w-[60%]')}>{display(e.id)}</span></li>)}
            </ul>
            {report.flags.length > 0 && <p className="pb-3 text-xs text-warn">Flags: {report.flags.join(' · ')}</p>}
        </Dialog>
    );
}
