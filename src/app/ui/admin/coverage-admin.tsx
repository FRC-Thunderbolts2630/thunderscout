'use client';

import { useEffect, useMemo, useState } from 'react';
import clsx from 'clsx';
import { useRouter } from 'next/navigation';
import { ChartBarIcon, ArrowPathIcon } from '@heroicons/react/24/outline';
import { PageHeader, PageBody } from '@/app/ui/primitives/page-header';
import { Pill } from '@/app/ui/primitives/pill';
import { Button } from '@/app/ui/primitives/button';
import { SegmentedControl } from '@/app/ui/primitives/segmented-control';
import { SkeletonRows } from '@/app/ui/primitives/skeleton';
import { EmptyState } from '@/app/ui/primitives/empty-state';
import { MenuSurface, type MenuItem } from '@/app/ui/primitives/menu';
import { EventChip } from '@/app/ui/shell/event-chip';
import { NoEvent } from '@/app/ui/shell/no-event';
import { api, ApiError } from '@/app/lib/client-api';
import type { Coverage, Slot } from '@/app/lib/analytics/coverage';
import { STATIONS, matchLabel, stationShort, type EventSummary } from '@/app/lib/types';
import { isPlayed } from '@/app/lib/schedule';
import { slotHref } from '@/app/lib/routes';

type Data = Coverage & { event: EventSummary };
type Filter = 'all' | 'missing' | 'duplicates';

const initials = (name: string) => name.replace(/^demo-/, '').split(/\s+/).map(p => p[0]).join('').slice(0, 2).toUpperCase();

export function CoverageAdmin() {
    const router = useRouter();
    const [data, setData] = useState<Data | null>(null);
    const [noEvent, setNoEvent] = useState(false);
    const [filter, setFilter] = useState<Filter>('all');
    const [menu, setMenu] = useState<{ anchor: DOMRect; slot: Slot; matchKey: string } | null>(null);
    const load = () => api<Data>('/api/admin/coverage').then(setData).catch(e => { if (e instanceof ApiError && e.reason === 'no_event') setNoEvent(true); });
    useEffect(() => { load(); }, []);

    const rows = useMemo(() => (data?.rows ?? []).filter(r => {
        if (filter === 'missing') return r.slots.some(s => s.status === 'missing');
        if (filter === 'duplicates') return r.slots.some(s => s.status === 'duplicate');
        return true;
    }), [data, filter]);
    const pct = data && data.totals.played ? Math.round((data.totals.scouted / Math.max(1, data.totals.played * 6)) * 100) : 0;

    const cellCls = (s: Slot) => ({
        done: 'bg-brand/20 text-brand', done_by_other: 'bg-info/15 text-info', duplicate: 'bg-warn/15 text-warn', missing: 'bg-danger/15 text-danger', future: 'text-fg-subtle', no_show: 'bg-surface-3 text-fg-muted',
    }[s.status]);
    const cellText = (s: Slot) => s.status === 'missing' ? '—' : s.status === 'future' ? (s.assigned ? initials(s.assigned.name) : '') : s.status === 'duplicate' ? `×${s.reports.length}` : initials(s.reports[0]?.scouterName ?? '');

    const items: MenuItem[] = menu ? [
        ...menu.slot.reports.map(r => ({ label: `Open report by ${r.scouterName}${r.status === 'flagged' ? ' (flagged)' : ''}`, onSelect: () => router.push(`/teams/${menu.slot.team}`) })),
        { label: `Scout this slot now`, onSelect: () => router.push(slotHref(menu.matchKey, menu.slot.station)) },
        { label: 'Change assignment', onSelect: () => router.push('/admin/assignments') },
    ] : [];

    return (
        <div className="flex flex-col h-full">
            <PageHeader title="Coverage" back={{ href: '/admin', label: 'Manage' }} status={<EventChip event={data?.event} />} primary={<Button variant="outline" onClick={load}><ArrowPathIcon className="w-4 h-4" /></Button>} />
            <PageBody>
                <div className="max-w-6xl w-full mx-auto flex flex-col gap-3 min-h-0 flex-1">
                    {noEvent && <NoEvent />}
                    {!noEvent && !data && <SkeletonRows rows={10} height={40} />}
                    {data && (
                        <>
                            <div className="flex flex-wrap items-center gap-2">
                                <Pill tone="brand" dot><span className="tabular-nums font-semibold text-fg">{pct}%</span> of played slots scouted</Pill>
                                <Pill tone={data.totals.missing ? 'danger' : 'muted'} dot><span className="tabular-nums font-semibold text-fg">{data.totals.missing}</span> missing</Pill>
                                <Pill tone={data.totals.duplicates ? 'warn' : 'muted'} dot><span className="tabular-nums font-semibold text-fg">{data.totals.duplicates}</span> duplicates</Pill>
                                <SegmentedControl className="ml-auto" label="Filter" value={filter} onChange={setFilter} options={[{ value: 'all', label: 'All' }, { value: 'missing', label: 'Missing' }, { value: 'duplicates', label: 'Duplicates' }]} />
                            </div>
                            {data.rows.length === 0 ? <EmptyState compact icon={ChartBarIcon} title="No schedule yet" /> : (
                                <div className="grid lg:grid-cols-[1fr_260px] gap-3 min-h-0 flex-1">
                                    <div className="relative -mx-4 sm:mx-0 sm:rounded-2xl border-y sm:border border-line/[0.08] bg-surface overflow-auto min-h-0">
                                        <table className="min-w-full border-separate border-spacing-0 text-sm" aria-label="Coverage grid">
                                            <thead className="sticky top-0 z-20"><tr className="h-11 bg-surface-2 text-[11px] uppercase tracking-wider font-semibold text-fg-muted"><th className="sticky left-0 z-30 bg-surface-2 px-3 text-left border-b border-line/10">Match</th>{STATIONS.map(s => <th key={s} className={clsx('px-1 text-center border-b border-line/10', s.startsWith('red') ? 'text-danger' : 'text-info')}>{stationShort(s)}</th>)}</tr></thead>
                                            <tbody>
                                                {rows.map(r => (
                                                    <tr key={r.match.id} data-testid="coverage-row" data-match={r.match.key} className={clsx(!isPlayed(r.match) && 'opacity-60')}>
                                                        <td className="sticky left-0 z-10 bg-surface px-3 h-10 border-b border-line/[0.06] font-semibold whitespace-nowrap">{matchLabel(r.match)}</td>
                                                        {r.slots.map(s => (
                                                            <td key={s.station} className="px-1 border-b border-line/[0.06]">
                                                                <button type="button" onClick={e => setMenu({ anchor: e.currentTarget.getBoundingClientRect(), slot: s, matchKey: r.match.key })} aria-label={`${matchLabel(r.match)} ${s.station} team ${s.team ?? ''}: ${s.status.replace('_', ' ')}`}
                                                                    className={clsx('focus-ring w-full min-w-[64px] h-10 sm:h-8 rounded-md flex flex-col items-center justify-center leading-none cursor-pointer', cellCls(s))}>
                                                                    <span className="text-[10px] tabular-nums opacity-70">{s.team}</span>
                                                                    <span className="text-xs font-bold">{cellText(s)}</span>
                                                                </button>
                                                            </td>
                                                        ))}
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                    <aside className="rounded-2xl border border-line/[0.08] bg-surface overflow-auto">
                                        <div className="px-3 h-11 flex items-center text-[11px] uppercase tracking-wider font-semibold text-fg-muted border-b border-line/10">Per scouter</div>
                                        <ul className="divide-y divide-line/[0.06] text-sm">
                                            {data.scouters.map(s => (
                                                <li key={s.scouterId} className="px-3 py-2 flex items-center gap-2"><span className="flex-1 truncate">{s.name}</span><span className="tabular-nums text-brand" title="done">{s.done}</span><span className="tabular-nums text-info" title="covered for others">+{s.covered}</span><span className={clsx('tabular-nums', s.missed ? 'text-danger' : 'text-fg-subtle')} title="missed">{s.missed}</span></li>
                                            ))}
                                        </ul>
                                        <p className="px-3 py-2 text-[11px] text-fg-subtle">done · covered · missed</p>
                                    </aside>
                                </div>
                            )}
                        </>
                    )}
                </div>
            </PageBody>
            <MenuSurface open={!!menu} onClose={() => setMenu(null)} anchor={menu?.anchor ?? null} items={items} title={menu ? `${menu.slot.station} · ${menu.slot.team} · ${menu.slot.status.replace('_', ' ')}${menu.slot.assigned ? ` · assigned ${menu.slot.assigned.name}` : ''}` : undefined} label="Slot actions" width={280} />
        </div>
    );
}
