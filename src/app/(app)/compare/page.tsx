'use client';

import { Suspense, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ScaleIcon, XMarkIcon } from '@heroicons/react/24/outline';
import { gameForYear } from '@/game';
import { PageHeader, PageBody } from '@/app/ui/primitives/page-header';
import { Card } from '@/app/ui/primitives/card';
import { SearchInput } from '@/app/ui/primitives/search-input';
import { SegmentedControl } from '@/app/ui/primitives/segmented-control';
import { EmptyState } from '@/app/ui/primitives/empty-state';
import { SkeletonRows } from '@/app/ui/primitives/skeleton';
import { EventChip } from '@/app/ui/shell/event-chip';
import { NoEvent } from '@/app/ui/shell/no-event';
import { TeamChip } from '@/app/ui/scout/team-chip';
import { useEventAnalytics } from '@/app/lib/hooks/use-event-analytics';
import { pickStat, type StatMode } from '@/app/lib/analytics/aggregate';
import { useSession } from '@/app/lib/auth/use-session';
import { fmtNum, fmtPct } from '@/app/lib/format';

const COLORS = ['rgb(var(--c-brand))', 'rgb(var(--c-info))', 'rgb(167 139 250)', 'rgb(var(--c-warn))'];

export default function ComparePage() {
    return <Suspense fallback={null}><Compare /></Suspense>;
}

function Compare() {
    const router = useRouter();
    const params = useSearchParams();
    const { session } = useSession();
    const { data, loading, noEvent } = useEventAnalytics();
    const [mode, setMode] = useState<StatMode>('mean');
    const [query, setQuery] = useState('');
    const teams = useMemo(() => (params.get('teams') ?? '').split(',').map(Number).filter(n => Number.isInteger(n) && n > 0).slice(0, 4), [params]);
    const setTeams = (ts: number[]) => router.replace(`/compare?teams=${ts.join(',')}`);
    const game = useMemo(() => (data ? gameForYear(data.event.year) : null), [data]);
    const aggs = useMemo(() => new Map((data?.aggregates ?? []).map(a => [a.team, a])), [data]);
    const candidates = useMemo(() => (data?.teams ?? []).filter(t => !teams.includes(t.number) && (!query || String(t.number).startsWith(query))).slice(0, 8), [data, teams, query]);

    return (
        <div className="flex flex-col h-full">
            <PageHeader title="Compare teams" back={{ href: '/teams', label: 'Teams' }} status={<EventChip event={data?.event} />} />
            <PageBody>
                <div className="max-w-5xl w-full mx-auto space-y-3">
                    {noEvent && <NoEvent />}
                    {!noEvent && loading && !data && <SkeletonRows rows={6} />}
                    {data && game && (
                        <>
                            <div className="flex flex-wrap items-center gap-2">
                                {teams.map((t, i) => <span key={t} className="inline-flex items-center gap-1 rounded-lg bg-surface border border-line/10 pl-1 pr-1.5 h-9"><span className="w-2.5 h-2.5 rounded-full" style={{ background: COLORS[i] }} /><TeamChip team={t} ours={t === session?.ourTeam} size="sm" href={`/teams/${t}`} /><button type="button" aria-label={`Remove ${t}`} onClick={() => setTeams(teams.filter(x => x !== t))} className="focus-ring rounded-md p-0.5 text-fg-subtle hover:text-fg"><XMarkIcon className="w-4 h-4" /></button></span>)}
                                {teams.length < 4 && <div className="relative"><SearchInput value={query} onChange={setQuery} label="Add team" placeholder="Add team…" inputMode="numeric" className="w-40" />
                                    {query && candidates.length > 0 && <div className="absolute z-30 mt-1 w-40 rounded-xl bg-surface-2 border border-line/10 shadow-pop p-1">{candidates.map(c => <button key={c.number} type="button" onClick={() => { setTeams([...teams, c.number]); setQuery(''); }} className="w-full text-left px-2 h-9 rounded-lg hover:bg-surface-3 text-sm font-display font-bold tabular-nums">{c.number}</button>)}</div>}
                                </div>}
                                <SegmentedControl className="ml-auto" label="Statistic" value={mode} onChange={setMode} options={[{ value: 'mean', label: 'Average' }, { value: 'ema', label: 'Recent' }, { value: 'capability', label: 'Ceiling' }]} />
                            </div>
                            {teams.length < 2 ? <EmptyState compact icon={ScaleIcon} title="Add at least two teams" description="Pick up to four teams to compare metric by metric." /> : (
                                <Card className="divide-y divide-line/[0.06]">
                                    {game.metrics.map(m => {
                                        const vals = teams.map(t => pickStat(aggs.get(t)?.metrics[m.key], mode));
                                        const max = Math.max(1e-9, ...vals.map(v => v ?? 0));
                                        const fmt = m.format === 'pct' ? fmtPct : (v: number | null) => fmtNum(v);
                                        return (
                                            <div key={m.key} className="px-4 py-2.5">
                                                <div className="flex items-center justify-between text-sm"><span className="font-medium">{m.label}</span>{m.lowerIsBetter && <span className="text-[11px] text-fg-subtle">lower is better</span>}</div>
                                                <div className="mt-1.5 space-y-1">
                                                    {teams.map((t, i) => (
                                                        <div key={t} className="flex items-center gap-2 text-xs">
                                                            <span className="w-12 tabular-nums font-semibold">{t}</span>
                                                            <div className="flex-1 h-3 rounded-full bg-surface-3 overflow-hidden"><div className="h-full rounded-full" style={{ width: `${((vals[i] ?? 0) / max) * 100}%`, background: COLORS[i] }} /></div>
                                                            <span className="w-12 text-right tabular-nums">{fmt(vals[i])}</span>
                                                        </div>
                                                    ))}
                                                </div>
                                            </div>
                                        );
                                    })}
                                </Card>
                            )}
                        </>
                    )}
                </div>
            </PageBody>
        </div>
    );
}
