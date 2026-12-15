'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import clsx from 'clsx';
import { ClipboardDocumentIcon, TableCellsIcon, LockClosedIcon } from '@heroicons/react/24/outline';
import { PageHeader, PageBody } from '@/app/ui/primitives/page-header';
import { Tag } from '@/app/ui/primitives/pill';
import { SkeletonRows } from '@/app/ui/primitives/skeleton';
import { EmptyState } from '@/app/ui/primitives/empty-state';
import { useToast } from '@/app/ui/primitives/toast';
import { scoutsMatches } from '@/app/lib/auth/permissions';
import { EventChip } from '@/app/ui/shell/event-chip';
import { NoEvent } from '@/app/ui/shell/no-event';
import { api, ApiError } from '@/app/lib/client-api';
import { EventSetup } from './event-setup';
import { SlotPicker } from './slot-picker';
import { slotChoices } from '@/app/lib/assignments/slot-choices';
import { dayKey } from '@/app/lib/assignments/generate';
import { STATIONS, matchLabel, stationShort, teamAtStation, type Assignment, type EventSummary, type Match, type Scouter, type Station } from '@/app/lib/types';
import { fmtTime } from '@/app/lib/format';

type Data = { event: EventSummary; assignments: Assignment[]; matches: Match[]; scouters: Scouter[]; scouted: Record<number, number>; lockedMatchIds: number[] };


export function AssignmentsAdmin() {
    const toast = useToast();
    const [data, setData] = useState<Data | null>(null);
    const [noEvent, setNoEvent] = useState(false);
    const [filterScouter, setFilterScouter] = useState<number | 'all'>('all');
    const [pick, setPick] = useState<{ match: Match; station: Station } | null>(null);
    const [avail, setAvail] = useState<{ daysOff: Record<number, string[]>; excluded: number[] } | null>(null);

    const load = useCallback(async () => {
        try {
            setData(await api<Data>('/api/admin/assignments')); setNoEvent(false);
            api<{ daysOff: Record<number, string[]>; excluded: number[] }>('/api/admin/availability').then(a => setAvail({ daysOff: a.daysOff, excluded: a.excluded })).catch(() => {});
        }
        catch (e) { if (e instanceof ApiError && e.reason === 'no_event') setNoEvent(true); else toast({ type: 'error', message: (e as Error).message }); }
    }, [toast]);
    useEffect(() => { load(); }, [load]);

    const byKey = useMemo(() => new Map((data?.assignments ?? []).map(a => [`${a.matchId}:${a.station}`, a])), [data]);
    const nameOf = useMemo(() => new Map((data?.scouters ?? []).map(s => [s.id, s.name])), [data]);
    // Scouters who can be put on a slot by hand.
    const scouts = useMemo(() => (data?.scouters ?? []).filter(s => s.active && scoutsMatches(s.role)), [data]);
    const locked = useMemo(() => new Set(data?.lockedMatchIds ?? []), [data]);
    const perScouter = useMemo(() => { const m = new Map<number, number>(); for (const a of data?.assignments ?? []) m.set(a.scouterId, (m.get(a.scouterId) ?? 0) + 1); return m; }, [data]);

    const setSlot = async (match: Match, station: Station, scouterId: number | null, lockedSlot = true) => {
        if (!data) return;
        await api('/api/admin/assignments/set', { body: { eventId: data.event.id, matchId: match.id, station, scouterId, locked: lockedSlot } });
        await load();
    };
    /** Change one robot's scouter, then offer Undo (back to who had it, with the same lock state). */
    const change = async (match: Match, station: Station, scouterId: number | null, lockedSlot: boolean) => {
        const before = byKey.get(`${match.id}:${station}`);
        setPick(null);
        try {
            await setSlot(match, station, scouterId, lockedSlot);
            const where = `${matchLabel(match)} ${stationShort(station)}`;
            const was = before ? nameOf.get(before.scouterId) : null;
            const message = scouterId === null ? `${where} is now unscouted${was ? ` · ${was} is free` : ''}.`
                : !lockedSlot ? `The app chooses ${where} again.`
                : `${nameOf.get(scouterId)} now scouts ${where}${was && before!.scouterId !== scouterId ? ` · ${was} is free` : ''}.`;
            toast({ type: 'success', message, action: { label: 'Undo', onClick: () => { setSlot(match, station, before?.scouterId ?? null, before?.locked ?? false).catch(e => toast({ type: 'error', message: (e as Error).message })); } } });
        } catch (e) { toast({ type: 'error', message: (e as Error).message }); }
    };
    const copyTsv = async () => {
        if (!data) return;
        const lines = [['Match', ...STATIONS.map(s => stationShort(s))].join('\t')];
        for (const m of data.matches) lines.push([matchLabel(m), ...STATIONS.map(s => { const a = byKey.get(`${m.id}:${s}`); return a ? `${nameOf.get(a.scouterId) ?? ''} (${teamAtStation(m, s) ?? ''})` : ''; })].join('\t'));
        await navigator.clipboard.writeText(lines.join('\n'));
        toast({ type: 'success', message: 'Assignments copied as a table.' });
    };

    const choices = useMemo(() => {
        if (!data || !pick) return [];
        return slotChoices({
            match: pick.match, station: pick.station, scouts, assignments: data.assignments, matches: data.matches,
            dayOf: m => dayKey(m.scheduledTime, data.event.timezone), daysOff: avail?.daysOff, excluded: new Set(avail?.excluded ?? []),
        });
    }, [data, pick, scouts, avail]);

    const visibleMatches = data?.matches ?? [];
    return (
        <div className="flex flex-col h-full">
            <PageHeader title="Assignments" back={{ href: '/admin', label: 'Manage' }} status={<EventChip event={data?.event} />}
                menuItems={[{ label: 'Copy as table (TSV)', icon: ClipboardDocumentIcon, onSelect: copyTsv }]} />
            <PageBody>
                <div className="max-w-7xl w-full mx-auto flex flex-col gap-3">
                    {noEvent && <NoEvent />}
                    {!noEvent && !data && <SkeletonRows rows={10} height={44} />}
                    {data && (
                        <>
                            <EventSetup onChanged={load} />
                            <div className="flex flex-wrap items-center gap-2 pt-2">
                                <h2 className="text-[11px] uppercase tracking-wider font-semibold text-fg-muted">Who scouts each match</h2>
                                <div className="ml-auto flex items-center gap-2">
                                    <label className="text-xs text-fg-muted" htmlFor="filter-scouter">Show</label>
                                    <select id="filter-scouter" value={filterScouter} onChange={e => setFilterScouter(e.target.value === 'all' ? 'all' : Number(e.target.value))} className="h-11 sm:h-9 rounded-lg bg-surface border border-line/12 px-2 text-sm text-fg">
                                        <option value="all">Everyone</option>
                                        {data.scouters.filter(s => s.active).map(s => <option key={s.id} value={s.id}>{s.name} ({perScouter.get(s.id) ?? 0})</option>)}
                                    </select>
                                </div>
                            </div>
                            {data.matches.length === 0 ? <EmptyState compact icon={TableCellsIcon} title="No schedule yet" description="Sync the event or paste a schedule first." /> : (
                                <div className="relative -mx-4 sm:mx-0 sm:rounded-2xl border-y sm:border border-line/[0.08] bg-surface overflow-auto max-h-[75vh]" data-testid="assignments-grid">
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
                                                            return (
                                                                <td key={s} className="px-1 border-b border-line/[0.06]">
                                                                    <button type="button" aria-label={`${matchLabel(m)} ${stationShort(s)} team ${team ?? ''}: ${a ? nameOf.get(a.scouterId) ?? 'assigned' : 'nobody'}. Change who scouts it`}
                                                                        onClick={() => setPick({ match: m, station: s })}
                                                                        className={clsx('focus-ring w-full h-10 sm:h-9 rounded-lg px-2 flex items-center gap-2 text-left transition-colors cursor-pointer',
                                                                            a ? 'bg-surface-3 hover:bg-[#283246]' : 'border border-dashed border-line/15 hover:border-brand/40 text-fg-subtle',
                                                                            dim && 'opacity-30')}>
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
                            <p className="text-xs text-fg-subtle">Tap a robot to change who scouts it. Changes you make (lock icon) stay when the app rebuilds; played and scouted matches never change.</p>
                        </>
                    )}
                </div>
            </PageBody>
            {pick && (() => {
                const cur = byKey.get(`${pick.match.id}:${pick.station}`);
                return (
                    <SlotPicker title={`${matchLabel(pick.match)} · ${stationShort(pick.station)} · team ${teamAtStation(pick.match, pick.station) ?? ''}`}
                        current={cur ? nameOf.get(cur.scouterId) ?? null : null} lockedByHand={!!cur?.locked} choices={choices}
                        onPick={id => change(pick.match, pick.station, id, true)}
                        onClear={cur ? () => change(pick.match, pick.station, null, true) : null}
                        onAuto={cur?.locked ? () => change(pick.match, pick.station, cur.scouterId, false) : null}
                        onClose={() => setPick(null)} />
                );
            })()}
        </div>
    );
}
