'use client';

import { useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowPathIcon, ArrowDownTrayIcon, FireIcon, Bars3BottomLeftIcon, Bars4Icon, ViewColumnsIcon, UsersIcon, TrophyIcon, BoltIcon, RocketLaunchIcon, ShieldCheckIcon, ArrowUpIcon, ScaleIcon } from '@heroicons/react/24/outline';
import Link from 'next/link';
import { gameForYear } from '@/game';
import { can } from '@/app/lib/auth/permissions';
import type { SummaryCard, TeamAggregate } from '@/game/types';
import { readExternal } from '@/game/external-lookup';
import { PageHeader, PageBody } from '@/app/ui/primitives/page-header';
import { Button } from '@/app/ui/primitives/button';
import { SegmentedControl } from '@/app/ui/primitives/segmented-control';
import { SearchInput } from '@/app/ui/primitives/search-input';
import { MenuButton } from '@/app/ui/primitives/menu';
import { Switch } from '@/app/ui/primitives/switch';
import { SkeletonCards, SkeletonRows } from '@/app/ui/primitives/skeleton';
import { EmptyState } from '@/app/ui/primitives/empty-state';
import { EventChip } from '@/app/ui/shell/event-chip';
import { NoEvent } from '@/app/ui/shell/no-event';
import { HeatTable, type HeatColumn } from '@/app/ui/table/heat-table';
import { StatTile } from './stat-tile';
import { useEventAnalytics } from '@/app/lib/hooks/use-event-analytics';
import { useSession } from '@/app/lib/auth/use-session';
import { usePersistentState } from '@/app/ui/primitives/use-media';
import { pickStat, type StatMode } from '@/app/lib/analytics/aggregate';
import { fmtNum, fmtPct, fmtInt } from '@/app/lib/format';

const ICONS = { trophy: TrophyIcon, bolt: BoltIcon, rocket: RocketLaunchIcon, shield: ShieldCheckIcon, 'arrow-up': ArrowUpIcon };

type Row = { team: number; nickname: string | null; agg: TeamAggregate | undefined; rank: number | undefined; epa: number | undefined; opr: number | undefined };

export function TeamsTable() {
    const router = useRouter();
    const { session } = useSession();
    const { data, loading, noEvent, error, refresh } = useEventAnalytics();
    const [mode, setMode] = usePersistentState<StatMode>('thunderscout_stat_mode', 'mean');
    const [heatmap, setHeatmap] = usePersistentState('thunderscout_heatmap', true);
    const [compact, setCompact] = usePersistentState('thunderscout_compact', false);
    const [allMetrics, setAllMetrics] = usePersistentState('thunderscout_all_metrics', false);
    const [query, setQuery] = useState('');
    const searchRef = useRef<HTMLInputElement>(null);
    const ourTeam = session?.ourTeam ?? 2630;
    const strategist = can(session?.role, 'strategy');
    const game = useMemo(() => (data ? gameForYear(data.event.year) : null), [data]);

    const rows: Row[] = useMemo(() => {
        if (!data || !game) return [];
        const aggs = new Map(data.aggregates.map(a => [a.team, a]));
        return data.teams.map(t => {
            const ext = data.external[t.number] ?? {};
            return {
                team: t.number, nickname: t.nickname, agg: aggs.get(t.number),
                rank: readExternal(ext, game.external.rank ?? { source: 'rankings', candidates: ['rank'] }),
                epa: readExternal(ext, game.external.epaTotal ?? { source: 'statbotics', candidates: ['epa_total'] }),
                opr: readExternal(ext, game.external.tbaOpr ?? { source: 'oprs', candidates: ['opr'] }),
            };
        }).filter(r => { const q = query.trim().toLowerCase(); return !q || String(r.team).includes(q) || (r.nickname ?? '').toLowerCase().includes(q); });
    }, [data, game, query]);

    const columns: HeatColumn<Row>[] = useMemo(() => {
        if (!game) return [];
        const metricCols = game.metrics.filter(m => allMetrics || m.defaultColumn).map((m): HeatColumn<Row> => ({
            key: m.key, label: m.shortLabel ?? m.label, lowerIsBetter: m.lowerIsBetter, width: Math.max(84, 10 + 7 * Math.max(...(m.shortLabel ?? m.label).split(' ').map(w => w.length))),
            value: r => pickStat(r.agg?.metrics[m.key], mode),
            format: m.format === 'pct' ? v => fmtPct(v) : m.format === 'int' ? v => fmtInt(v) : v => fmtNum(v),
        }));
        return [
            { key: 'team', label: 'Team', heat: false, width: 120, align: 'left', value: r => <span className="flex items-center gap-2"><span className="font-display font-bold tabular-nums text-base">{r.team}</span><span className="hidden lg:inline text-xs text-fg-muted truncate max-w-[9rem]">{r.nickname ?? ''}</span></span>, sortValue: r => r.team },
            { key: 'rank', label: 'Rank', heat: false, width: 64, value: r => r.rank, format: fmtInt, lowerIsBetter: true },
            { key: 'n', label: 'Matches', heat: false, width: 88, value: r => r.agg?.n ?? 0, format: fmtInt },
            ...metricCols,
            { key: 'consistency', label: 'Consistency', width: 112, value: r => (r.agg ? r.agg.consistency : null), format: v => fmtPct(v) },
            { key: 'epa', label: 'EPA', value: r => r.epa, format: fmtNum },
            { key: 'opr', label: 'OPR', value: r => r.opr, format: fmtNum },
        ];
    }, [game, mode, allMetrics]);

    const best = (card: SummaryCard) => {
        const withData = rows.filter(r => r.agg && r.agg.n > 0);
        if (!withData.length) return null;
        const v = (r: Row) => pickStat(r.agg?.metrics[card.metric], mode) ?? (card.pick === 'max' ? -Infinity : Infinity);
        return withData.reduce((b, r) => ((card.pick === 'max' ? v(r) > v(b) : v(r) < v(b)) || (v(r) === v(b) && r.team < b.team) ? r : b));
    };

    return (
        <div className="flex flex-col h-full">
            <PageHeader title="Teams" back={{ href: '/', label: 'Home' }} status={<EventChip event={data?.event} />}
                primary={strategist ? <Link href="/admin/export"><Button variant="outline"><ArrowDownTrayIcon className="w-4 h-4" /><span className="hidden sm:inline">Export</span></Button></Link> : undefined}
                menuItems={[{ label: 'Refresh', icon: ArrowPathIcon, onSelect: refresh }, ...(strategist ? [{ label: 'Compare teams', icon: ScaleIcon, onSelect: () => router.push('/compare') }] : [])]} />
            <PageBody>
                <div className="max-w-7xl w-full mx-auto flex flex-col gap-3 min-h-0 flex-1">
                    {noEvent && <NoEvent />}
                    {error && <div role="alert" className="rounded-xl border border-danger/30 bg-danger/[0.07] px-4 py-3 text-sm text-red-400">{error}</div>}
                    {loading && !data && <><SkeletonCards count={4} className="grid-cols-2 sm:grid-cols-4" /><SkeletonRows rows={12} /></>}
                    {data && game && (
                        <>
                            <div className="flex sm:grid sm:grid-cols-4 gap-2.5 sm:gap-3 overflow-x-auto snap-x snap-mandatory no-scrollbar -mx-4 px-4 sm:mx-0 sm:px-0">
                                {game.summaryCards.map(c => {
                                    const b = best(c);
                                    const Icon = ICONS[c.icon];
                                    const metric = game.metrics.find(m => m.key === c.metric);
                                    return (
                                        <StatTile key={c.key} testId={c.key} accent={c.accent} className="shrink-0 w-[44%] min-w-[150px] sm:w-auto snap-start"
                                            label={<span className="inline-flex items-center gap-1.5"><Icon className="w-3.5 h-3.5" />{c.label}</span>}
                                            value={b ? b.team : '–'} sub={b ? `${metric?.label ?? c.metric} ${fmtNum(pickStat(b.agg?.metrics[c.metric], mode))}` : 'No scouting data yet'}
                                            onClick={b ? () => router.push(`/teams/${b.team}`) : undefined} />
                                    );
                                })}
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                                <SearchInput ref={searchRef} value={query} onChange={setQuery} label="Find team" placeholder="Find team…" inputMode="numeric" shortcut="/" className="flex-1 min-w-[160px] sm:max-w-xs" />
                                <SegmentedControl label="Statistic" value={mode} onChange={setMode} options={[{ value: 'mean', label: 'Average' }, { value: 'ema', label: 'Recent' }, { value: 'capability', label: 'Ceiling' }]} />
                                <div className="ml-auto">
                                    <MenuButton align="end" width={280} label="View options" title="View" renderTrigger={p => <Button variant="outline" className="px-3" {...p}><ViewColumnsIcon className="w-4 h-4" /><span className="hidden sm:inline">View</span></Button>}>
                                        <div className="px-1.5 pb-1">
                                            <Switch icon={FireIcon} label="Heatmap colours" checked={heatmap} onChange={setHeatmap} />
                                            <Switch icon={compact ? Bars4Icon : Bars3BottomLeftIcon} label="Compact rows" checked={compact} onChange={setCompact} />
                                            <Switch icon={ViewColumnsIcon} label="All metrics" checked={allMetrics} onChange={setAllMetrics} hint={`${game.metrics.length} columns`} />
                                            <p className="px-1.5 pt-2 text-[11px] text-fg-subtle">Average = mean of all matches · Recent = weighted to the last matches · Ceiling = 90th percentile of the best 12.</p>
                                        </div>
                                    </MenuButton>
                                </div>
                            </div>
                            {data.reportCount === 0 && <div className="rounded-xl border border-info/30 bg-info/[0.07] px-4 py-2.5 text-sm">No scouting data yet. Rank, EPA and OPR come from The Blue Alliance and Statbotics.</div>}
                            {rows.length === 0 ? <EmptyState compact icon={UsersIcon} title="No teams" description="Sync the event or paste a schedule first." /> : (
                                <div className="flex-1 min-h-0">
                                    <HeatTable columns={columns} rows={rows} rowKey={r => r.team} heatmap={heatmap} compact={compact} ariaLabel="Teams" defaultSort={{ key: game.predictionMetric, dir: 'desc' }}
                                        highlight={r => r.team === ourTeam} rowData={r => ({ team: r.team })} onRowClick={r => router.push(`/teams/${r.team}`)} />
                                </div>
                            )}
                        </>
                    )}
                </div>
            </PageBody>
        </div>
    );
}
