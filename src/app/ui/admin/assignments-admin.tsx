'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import clsx from 'clsx';
import { ScaleIcon, ArrowsRightLeftIcon, ClipboardDocumentIcon, TableCellsIcon, LockClosedIcon, LockOpenIcon } from '@heroicons/react/24/outline';
import { PageHeader, PageBody } from '@/app/ui/primitives/page-header';
import { Button } from '@/app/ui/primitives/button';
import { Dialog } from '@/app/ui/primitives/dialog';
import { Field, TextInput } from '@/app/ui/primitives/field';
import { Switch } from '@/app/ui/primitives/switch';
import { MenuSurface, type MenuItem } from '@/app/ui/primitives/menu';
import { Pill, Tag } from '@/app/ui/primitives/pill';
import { SkeletonRows } from '@/app/ui/primitives/skeleton';
import { EmptyState } from '@/app/ui/primitives/empty-state';
import { useToast } from '@/app/ui/primitives/toast';
import { scoutsMatches } from '@/app/lib/auth/permissions';
import { EventChip } from '@/app/ui/shell/event-chip';
import { NoEvent } from '@/app/ui/shell/no-event';
import { api, ApiError } from '@/app/lib/client-api';
import { STATIONS, matchLabel, stationShort, teamAtStation, type Assignment, type EventSummary, type Match, type Scouter, type Station } from '@/app/lib/types';
import { fmtTime } from '@/app/lib/format';

type Data = { event: EventSummary; assignments: Assignment[]; matches: Match[]; scouters: Scouter[]; scouted: Record<number, number>; lockedMatchIds: number[] };

const perScouterOf = (assignments: Assignment[], id: number) => assignments.filter(a => a.scouterId === id).length;

export function AssignmentsAdmin() {
    const toast = useToast();
    const [data, setData] = useState<Data | null>(null);
    const [noEvent, setNoEvent] = useState(false);
    const [gen, setGen] = useState(false);
    const [auto, setAuto] = useState<{ auto: boolean; blockSize: number }>({ auto: true, blockSize: 5 });
    const [filterScouter, setFilterScouter] = useState<number | 'all'>('all');
    const [menu, setMenu] = useState<{ anchor: DOMRect; match: Match; station: Station } | null>(null);
    const [swapFrom, setSwapFrom] = useState<Assignment | null>(null);

    const load = useCallback(async () => {
        try {
            setData(await api<Data>('/api/admin/assignments')); setNoEvent(false);
            api<{ auto: boolean; blockSize: number }>('/api/admin/availability').then(a => setAuto({ auto: a.auto, blockSize: a.blockSize })).catch(() => {});
        }
        catch (e) { if (e instanceof ApiError && e.reason === 'no_event') setNoEvent(true); else toast({ type: 'error', message: (e as Error).message }); }
    }, [toast]);
    useEffect(() => { load(); }, [load]);

    const byKey = useMemo(() => new Map((data?.assignments ?? []).map(a => [`${a.matchId}:${a.station}`, a])), [data]);
    const nameOf = useMemo(() => new Map((data?.scouters ?? []).map(s => [s.id, s.name])), [data]);
    const present = useMemo(() => (data?.scouters ?? []).filter(s => s.active && s.present && scoutsMatches(s.role)), [data]);
    const spread = useMemo(() => { const v = present.map(s => perScouterOf(data?.assignments ?? [], s.id)); return v.length ? { min: Math.min(...v), max: Math.max(...v), avg: v.reduce((a, b) => a + b, 0) / v.length } : null; }, [present, data]);
    const locked = useMemo(() => new Set(data?.lockedMatchIds ?? []), [data]);
    const perScouter = useMemo(() => { const m = new Map<number, number>(); for (const a of data?.assignments ?? []) m.set(a.scouterId, (m.get(a.scouterId) ?? 0) + 1); return m; }, [data]);

    const setSlot = async (match: Match, station: Station, scouterId: number | null, lockedSlot = true) => {
        if (!data) return;
        await api('/api/admin/assignments/set', { body: { eventId: data.event.id, matchId: match.id, station, scouterId, locked: lockedSlot } });
        load();
    };
    const swap = async (a: Assignment, b: Assignment) => {
        await api('/api/admin/assignments/swap', { body: { aId: a.id, bId: b.id } });
        setSwapFrom(null);
        toast({ type: 'success', message: `Swapped ${nameOf.get(a.scouterId)} and ${nameOf.get(b.scouterId)}.` });
        load();
    };
    const copyTsv = async () => {
        if (!data) return;
        const lines = [['Match', ...STATIONS.map(s => stationShort(s))].join('\t')];
        for (const m of data.matches) lines.push([matchLabel(m), ...STATIONS.map(s => { const a = byKey.get(`${m.id}:${s}`); return a ? `${nameOf.get(a.scouterId) ?? ''} (${teamAtStation(m, s) ?? ''})` : ''; })].join('\t'));
        await navigator.clipboard.writeText(lines.join('\n'));
        toast({ type: 'success', message: 'Assignments copied as a table.' });
    };

    const menuItems: MenuItem[] = menu ? [
        ...(present.length ? present : data?.scouters.filter(s => s.active) ?? []).map(s => ({ label: `${s.name} · ${perScouter.get(s.id) ?? 0}`, onSelect: () => setSlot(menu.match, menu.station, s.id) })),
        { type: 'separator' as const },
        { label: 'Clear', danger: true, onSelect: () => setSlot(menu.match, menu.station, null) },
    ] : [];

    const visibleMatches = data?.matches ?? [];
    return (
        <div className="flex flex-col h-full">
            <PageHeader title="Assignments" back={{ href: '/admin', label: 'Manage' }} status={<EventChip event={data?.event} />}
                primary={<Button variant="primary" onClick={() => setGen(true)}><ScaleIcon className="w-4 h-4" /> Rebalance…</Button>}
                menuItems={[{ label: 'Copy as table (TSV)', icon: ClipboardDocumentIcon, onSelect: copyTsv }]} />
            <PageBody>
                <div className="max-w-7xl w-full mx-auto flex flex-col gap-3 min-h-0 flex-1">
                    {noEvent && <NoEvent />}
                    {!noEvent && !data && <SkeletonRows rows={10} height={44} />}
                    {data && (
                        <>
                            <div className="flex flex-wrap items-center gap-2">
                                <Pill tone={present.length ? 'brand' : 'warn'} dot><span className="tabular-nums font-semibold text-fg">{present.length}</span> present</Pill>
                                <Pill tone={auto.auto ? 'info' : 'muted'} dot testId="auto-pill">{auto.auto ? 'Auto' : 'Manual'} · blocks of {auto.blockSize}</Pill>
                                {spread && <Pill tone={spread.max - spread.min > auto.blockSize ? 'warn' : 'muted'} dot testId="fairness">Slots each: <span className="tabular-nums font-semibold text-fg">{spread.min}–{spread.max}</span> (avg {spread.avg.toFixed(1)})</Pill>}
                                {swapFrom && <Tag tone="info"><ArrowsRightLeftIcon className="w-3 h-3 mr-1" />Pick the slot to swap with {nameOf.get(swapFrom.scouterId)} · <button className="underline" onClick={() => setSwapFrom(null)}>cancel</button></Tag>}
                                <div className="ml-auto flex items-center gap-2">
                                    <label className="text-xs text-fg-muted" htmlFor="filter-scouter">Show</label>
                                    <select id="filter-scouter" value={filterScouter} onChange={e => setFilterScouter(e.target.value === 'all' ? 'all' : Number(e.target.value))} className="h-11 sm:h-9 rounded-lg bg-surface border border-line/12 px-2 text-sm text-fg">
                                        <option value="all">Everyone</option>
                                        {data.scouters.filter(s => s.active).map(s => <option key={s.id} value={s.id}>{s.name} ({perScouter.get(s.id) ?? 0})</option>)}
                                    </select>
                                </div>
                            </div>
                            {present.length === 0 && <div role="alert" className="rounded-xl border border-warn/30 bg-warn/[0.07] px-4 py-2.5 text-sm">No scouters are marked present. Mark them on the Users page and matches are assigned automatically.</div>}
                            {data.matches.length === 0 ? <EmptyState compact icon={TableCellsIcon} title="No schedule yet" description="Sync the event or paste a schedule first." /> : (
                                <div className="relative -mx-4 sm:mx-0 sm:rounded-2xl border-y sm:border border-line/[0.08] bg-surface overflow-auto flex-1 min-h-0">
                                    <table className="min-w-full border-separate border-spacing-0 text-sm" aria-label="Assignments grid">
                                        <thead className="sticky top-0 z-20">
                                            <tr className="h-12 bg-surface-2 text-[11px] uppercase tracking-wider font-semibold text-fg-muted">
                                                <th className="sticky left-0 z-30 bg-surface-2 px-3 text-left border-b border-line/10">Match</th>
                                                {STATIONS.map(s => <th key={s} className={clsx('px-2 text-left border-b border-line/10 min-w-[120px]', s.startsWith('red') ? 'text-danger' : 'text-info')}>{stationShort(s)}</th>)}
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {visibleMatches.map(m => {
                                                const isLocked = locked.has(m.id);
                                                const when = m.predictedTime ?? m.scheduledTime;
                                                return (
                                                    <tr key={m.id} data-testid="assignment-row" data-match={m.key} className={clsx('border-b border-line/[0.06]', isLocked && 'opacity-70')}>
                                                        <td className="sticky left-0 z-10 bg-surface px-3 h-11 border-b border-line/[0.06] whitespace-nowrap">
                                                            <span className="font-semibold">{matchLabel(m)}</span>
                                                            <span className="ml-2 text-[11px] text-fg-subtle tabular-nums">{when ? fmtTime(when, data.event.timezone) : ''}</span>
                                                            {isLocked && <Tag tone="muted" className="ml-2">scouted</Tag>}
                                                        </td>
                                                        {STATIONS.map(s => {
                                                            const a = byKey.get(`${m.id}:${s}`);
                                                            const team = teamAtStation(m, s);
                                                            const dim = filterScouter !== 'all' && a?.scouterId !== filterScouter;
                                                            const isSwapSource = !!a && swapFrom?.id === a.id;
                                                            return (
                                                                <td key={s} className="px-1 border-b border-line/[0.06]">
                                                                    <button type="button" aria-label={`Assign ${matchLabel(m)} ${s} team ${team ?? ''}`}
                                                                        onClick={e => {
                                                                            if (swapFrom && a && a.id !== swapFrom.id) { swap(swapFrom, a); return; }
                                                                            setMenu({ anchor: e.currentTarget.getBoundingClientRect(), match: m, station: s });
                                                                        }}
                                                                        onContextMenu={e => { e.preventDefault(); if (a) setSwapFrom(a); }}
                                                                        className={clsx('focus-ring w-full h-10 sm:h-9 rounded-lg px-2 flex items-center gap-2 text-left transition-colors cursor-pointer',
                                                                            a ? 'bg-surface-3 hover:bg-[#283246]' : 'border border-dashed border-line/15 hover:border-brand/40 text-fg-subtle',
                                                                            dim && 'opacity-30', isSwapSource && 'ring-2 ring-info')}>
                                                                        <span className="text-[11px] tabular-nums text-fg-subtle w-9 shrink-0">{team ?? ''}</span>
                                                                        <span className="truncate text-sm flex-1">{a ? nameOf.get(a.scouterId) ?? `#${a.scouterId}` : '—'}</span>
                                                                        {a?.locked && <LockClosedIcon data-testid="slot-locked" className="w-3 h-3 shrink-0 text-warn" aria-label="Set by hand" />}
                                                                    </button>
                                                                </td>
                                                            );
                                                        })}
                                                    </tr>
                                                );
                                            })}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                            <p className="text-xs text-fg-subtle">Tap a cell to assign by hand: it gets a lock and automatic assignment leaves it alone. Right-click (or long-press) a cell, then tap another to swap. Played and scouted matches never change.</p>
                        </>
                    )}
                </div>
            </PageBody>
            <MenuSurface open={!!menu} onClose={() => setMenu(null)} anchor={menu?.anchor ?? null} items={menuItems} title={menu ? `${matchLabel(menu.match)} · ${stationShort(menu.station)} · ${teamAtStation(menu.match, menu.station) ?? ''}` : undefined} label="Assign scouter" width={260}>
                {menu && byKey.get(`${menu.match.id}:${menu.station}`)?.locked && (
                    <button type="button" role="menuitem" onClick={() => { const a = byKey.get(`${menu.match.id}:${menu.station}`)!; setSlot(menu.match, menu.station, a.scouterId, false); setMenu(null); }} className="w-full flex items-center gap-3 rounded-lg px-3 h-12 sm:h-9 text-left text-[15px] sm:text-sm text-fg hover:bg-surface-3"><LockOpenIcon className="w-4 h-4 text-fg-muted" /> Back to automatic</button>
                )}
                {menu && byKey.get(`${menu.match.id}:${menu.station}`) && (
                    <button type="button" role="menuitem" onClick={() => { setSwapFrom(byKey.get(`${menu.match.id}:${menu.station}`)!); setMenu(null); }} className="w-full flex items-center gap-3 rounded-lg px-3 h-12 sm:h-9 text-left text-[15px] sm:text-sm text-fg hover:bg-surface-3"><ArrowsRightLeftIcon className="w-4 h-4 text-fg-muted" /> Swap with…</button>
                )}
            </MenuSurface>
            {gen && data && <RebalanceDialog event={data.event} scouters={present} matchCount={data.matches.filter(m => m.redScore === null).length} initialBlock={auto.blockSize} initialAuto={auto.auto} onClose={() => setGen(false)} onDone={() => { setGen(false); load(); }} />}
        </div>
    );
}

function RebalanceDialog({ event, scouters, matchCount, initialBlock, initialAuto, onClose, onDone }: { event: EventSummary; scouters: Scouter[]; matchCount: number; initialBlock: number; initialAuto: boolean; onClose: () => void; onDone: () => void }) {
    const toast = useToast();
    const [blockSize, setBlockSize] = useState(String(initialBlock));
    const [auto, setAuto] = useState(initialAuto);
    const [busy, setBusy] = useState(false);
    const est = scouters.length ? Math.round((matchCount * 6) / scouters.length) : 0;
    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        setBusy(true);
        try {
            const r = await api<{ assigned: number; matches: number; scouters: number; openSlots: number }>('/api/admin/assignments/rebalance', { body: { eventId: event.id, blockSize: Math.min(20, Math.max(1, Number(blockSize) || 5)), auto } });
            toast({ type: r.openSlots ? 'info' : 'success', message: `${r.assigned} slots over ${r.matches} matches shared by ${r.scouters} scouters${r.openSlots ? ` · ${r.openSlots} slots left open (not enough scouters)` : ''}.` });
            onDone();
        } catch (err) { toast({ type: 'error', message: err instanceof ApiError ? err.message : 'Rebalance failed' }); setBusy(false); }
    };
    return (
        <Dialog title="Rebalance assignments" description={`${scouters.length} scouters present · ${matchCount} matches · about ${est} slots each.`} onClose={onClose} size="sm"
            footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" type="submit" form="rebalance-form" loading={busy} disabled={scouters.length === 0}>Rebalance now</Button></>}>
            <form id="rebalance-form" onSubmit={submit} className="space-y-3 pb-2">
                <Field label="Block size" htmlFor="blockSize" hint="Matches in a row before a scouter rotates out for a break."><TextInput id="blockSize" inputMode="numeric" value={blockSize} onChange={e => setBlockSize(e.target.value)} /></Field>
                <Switch label="Assign automatically" checked={auto} onChange={setAuto} hint="on schedule or people changes" />
                <p className="text-xs text-fg-subtle">Work and breaks are shared equally between the scouters who are here that day. Played or scouted matches and the cells you set by hand (lock icon) are kept.</p>
            </form>
        </Dialog>
    );
}
