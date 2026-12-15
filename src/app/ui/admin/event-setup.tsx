'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import clsx from 'clsx';
import { SparklesIcon, ArrowPathIcon, ArrowUturnLeftIcon, CheckCircleIcon, UserGroupIcon } from '@heroicons/react/24/outline';
import { Card, CardLabel } from '@/app/ui/primitives/card';
import { Button } from '@/app/ui/primitives/button';
import { Tag } from '@/app/ui/primitives/pill';
import { SkeletonRows } from '@/app/ui/primitives/skeleton';
import { useToast } from '@/app/ui/primitives/toast';
import { useConfirm } from '@/app/ui/primitives/confirm';
import { api } from '@/app/lib/client-api';
import { fmtTime } from '@/app/lib/format';
import type { EventSummary, Role } from '@/app/lib/types';

export type Setup = {
    event: EventSummary; days: string[]; matchesPerDay: Record<string, number>; auto: boolean; blockSize: number;
    /** Scouters (role scouter); everyone scouts every day unless taken off (`excluded`) or off that day. */
    scouts: { id: number; name: string; role: Role }[]; excluded: number[]; daysOff: Record<number, string[]>;
    slots: Record<number, Record<string, number>>; created: boolean; matchCount: number;
    lastChange: { message: string; at: string } | null;
};
type Load = { scouterId: number; slots: number; blocks: number; longestRun: number; distinctTeams: number; maxSameTeam: number; breaks: number; avgBreak: number | null };
type Preview = { assigned: number; matches: number; scouters: number; openSlots: number; loads: Load[]; summary: string };

const dayLabel = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('en', { weekday: 'short', day: 'numeric', month: 'short' });

/**
 * The lead's event setup, top of the Assignments page:
 *   1. who scouts this event and on which days: every scouter is here every day by default; tap a day
 *      to mark it off (one-day scouters: tap the other days),
 *   2. how many matches in a row before a break, with a live preview,
 *   3. "Create assignments": every scouter gets their matches; later changes rebuild automatically.
 */
export function EventSetup({ onChanged }: { onChanged: () => void }) {
    const toast = useToast();
    const confirm = useConfirm();
    const [s, setS] = useState<Setup | null>(null);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [block, setBlock] = useState(5);
    const [preview, setPreview] = useState<Preview | null>(null);
    const [busy, setBusy] = useState(false);
    const previewSeq = useRef(0);

    const load = useCallback(async () => {
        const d = await api<Setup>('/api/admin/availability');
        setS(d); setBlock(d.blockSize);
        return d;
    }, []);
    useEffect(() => { load().then(() => setLoadError(null)).catch(e => setLoadError((e as Error).message)); }, [load]);

    const excluded = useMemo(() => new Set(s?.excluded ?? []), [s]);
    const isOn = useCallback((id: number) => !excluded.has(id), [excluded]);
    const hereOn = useCallback((id: number, day: string) => isOn(id) && !(s?.daysOff[id] ?? []).includes(day), [isOn, s]);
    const refreshPreview = useCallback(async (size: number) => {
        if (!s) return;
        const seq = ++previewSeq.current;
        try {
            const p = await api<Preview>('/api/admin/assignments/rebalance', { body: { eventId: s.event.id, blockSize: size, dryRun: true } });
            if (seq === previewSeq.current) setPreview(p);
        } catch { /* preview is best effort */ }
    }, [s]);
    useEffect(() => { if (s) refreshPreview(block); }, [s, block, refreshPreview]);

    const save = async (body: Record<string, unknown>) => {
        if (!s) return;
        try {
            const r = await api<{ rebuild: { ran: boolean; summary: string } }>('/api/admin/availability', { method: 'PUT', body: { eventId: s.event.id, ...body } });
            await load();
            if (r.rebuild.ran) { toast({ type: 'info', message: `Assignments updated: ${r.rebuild.summary}.` }); onChanged(); }
        } catch (e) { toast({ type: 'error', message: (e as Error).message }); load(); }
    };
    // One request per tap; the server works out the rest (so quick taps never mix states).
    const toggleScout = (id: number) => save({ scouterIds: [id], scouting: !isOn(id) });
    const toggleDay = (id: number, day: string) => save({ scouterId: id, day, here: !hereOn(id, day) });
    const everyone = (on: boolean) => s && s.scouts.length > 0 && save({ scouterIds: s.scouts.map(x => x.id), scouting: on });
    const startOver = async () => {
        if (!s || !(await confirm({ title: 'Start over?', message: 'Removes the automatic assignments of matches that are not played or scouted yet, and goes back to "not created". Cells you set by hand stay. Scouters see no matches until you create the assignments again.', confirmLabel: 'Start over' }))) return;
        try {
            const r = await api<{ removed: number }>('/api/admin/assignments/rebalance', { body: { eventId: s.event.id, reset: true } });
            toast({ type: 'success', message: `Started over: ${r.removed} automatic slots removed.` });
            await load(); onChanged();
        } catch (e) { toast({ type: 'error', message: (e as Error).message }); }
    };

    const create = async () => {
        if (!s) return;
        if (s.created && !(await confirm({ title: 'Rebuild all assignments?', message: 'Matches that are not played or scouted yet are shared again. Cells you set by hand (lock icon) are kept.', confirmLabel: 'Rebuild' }))) return;
        setBusy(true);
        try {
            const r = await api<Preview>('/api/admin/assignments/rebalance', { body: { eventId: s.event.id, blockSize: block, create: !s.created } });
            toast({ type: r.openSlots ? 'info' : 'success', message: s.created ? `Rebuilt: ${r.summary}.` : `${r.assigned} slots for ${r.scouters} scouters. Everyone can see their matches now.${r.openSlots ? ` ${r.openSlots} slots stay open (not enough scouters).` : ''}` });
            await load(); onChanged();
        } catch (e) { toast({ type: 'error', message: (e as Error).message }); }
        finally { setBusy(false); }
    };

    if (!s) {
        return loadError
            ? <div role="alert" className="rounded-xl border border-danger/30 bg-danger/[0.07] px-4 py-3 text-sm text-red-400">Could not load the event setup: {loadError}</div>
            : <SkeletonRows rows={4} height={48} />;
    }
    const scouting = s.scouts.filter(x => isOn(x.id));
    const loads = new Map((preview?.loads ?? []).map(l => [l.scouterId, l]));
    const pl = (preview?.loads ?? []).filter(l => isOn(l.scouterId) && l.slots > 0);
    const slotsRange = pl.length ? [Math.min(...pl.map(l => l.slots)), Math.max(...pl.map(l => l.slots))] : null;
    const avgSlots = pl.length ? Math.round(pl.reduce((a, l) => a + l.slots, 0) / pl.length) : null;
    // Average break, measured on the planned schedule (every break of every scouter counts once).
    const allBreaks = pl.reduce((a, l) => a + (l.breaks ?? 0), 0);
    const avgBreak = allBreaks ? Math.round(pl.reduce((a, l) => a + (l.avgBreak ?? 0) * (l.breaks ?? 0), 0) / allBreaks) : null;
    const noDays = s.days.length === 0;

    return (
        <Card as="section" aria-label="Event setup" data-testid="event-setup" className="p-4 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                    <CardLabel>Scouts for this event</CardLabel>
                    <p className="mt-1 text-sm text-fg-muted">
                        {s.created
                            ? <>Assignments are live. Changes here update them automatically.{s.lastChange && <span className="block text-xs text-fg-subtle mt-0.5" data-testid="last-change">Last update {fmtTime(s.lastChange.at, s.event.timezone)} · {s.lastChange.message}</span>}</>
                            : 'Every scouter is here every day. Tap a day to mark it off, choose the rotation, then create the assignments.'}
                    </p>
                </div>
                <div className="flex items-center gap-2">
                    {s.created && <Button size="sm" variant="ghost" onClick={startOver}><ArrowUturnLeftIcon className="w-4 h-4" /> Start over</Button>}
                    {s.created ? <Tag tone="brand"><CheckCircleIcon className="w-3.5 h-3.5 mr-1" aria-hidden="true" />Live</Tag> : <Tag tone="warn">Not created yet</Tag>}
                </div>
            </div>

            {s.scouts.length === 0 ? (
                <p className="text-sm text-fg-muted flex items-center gap-2"><UserGroupIcon className="w-5 h-5 text-info" aria-hidden="true" />No scouters yet. Add them on the Users page first.</p>
            ) : (
                <>
                    <div className="flex flex-wrap items-center gap-2 text-sm">
                        <span className="text-fg-muted"><span className="font-semibold text-fg tabular-nums" data-testid="roster-count">{scouting.length}</span> of {s.scouts.length} scouting</span>
                        <Button size="sm" variant="outline" onClick={() => everyone(true)} title="Everyone here on every day">Everyone</Button>
                        <Button size="sm" variant="ghost" onClick={() => everyone(false)} title="Take everyone off this event">Nobody</Button>
                    </div>
                    <div className="-mx-4 sm:mx-0 sm:rounded-xl border-y sm:border border-line/[0.08] overflow-x-auto">
                        <table className="min-w-full text-sm border-separate border-spacing-0" aria-label="Who scouts on which day">
                            <thead>
                                <tr className="h-11 bg-surface-2 text-[11px] uppercase tracking-wider font-semibold text-fg-muted">
                                    <th scope="col" className="sticky left-0 z-10 bg-surface-2 px-3 text-left">Scouter</th>
                                    {noDays
                                        ? <th scope="col" className="px-2 text-center">Scouts this event</th>
                                        : s.days.map(d => <th key={d} scope="col" className="px-2 text-center whitespace-nowrap">{dayLabel(d)}<div className="normal-case tracking-normal font-normal text-fg-subtle">{s.matchesPerDay[d] ?? 0} matches</div></th>)}
                                    <th scope="col" className="px-3 text-right">{s.created ? 'Matches' : 'Preview'}</th>
                                </tr>
                            </thead>
                            <tbody>
                                {s.scouts.map(x => {
                                    const on = isOn(x.id);
                                    const l = loads.get(x.id);
                                    return (
                                        <tr key={x.id} data-testid="roster-row" data-scouter={x.name} className={clsx(!on && 'opacity-60')}>
                                            <td className="sticky left-0 z-10 bg-surface px-3 h-12 border-t border-line/[0.06] whitespace-nowrap">
                                                <span className="font-medium">{x.name}</span>
                                            </td>
                                            {noDays ? (
                                                <td className="px-1.5 border-t border-line/[0.06] text-center">
                                                    <DayCell on={on} label={`${x.name} scouts this event`} onClick={() => toggleScout(x.id)} text={on ? 'Scouting' : 'Not scouting'} />
                                                </td>
                                            ) : s.days.map(d => {
                                                const here = hereOn(x.id, d);
                                                return (
                                                    <td key={d} className="px-1.5 border-t border-line/[0.06] text-center">
                                                        <DayCell on={here} label={`${x.name} on ${dayLabel(d)}`} onClick={() => toggleDay(x.id, d)} text={here ? 'Here' : 'Off'} />
                                                    </td>
                                                );
                                            })}
                                            <td className="px-3 border-t border-line/[0.06] text-right tabular-nums">
                                                {on ? <span className="font-semibold">{s.created ? Object.values(s.slots[x.id] ?? {}).reduce((a, b) => a + b, 0) : l?.slots ?? '…'}</span> : <span className="text-fg-subtle">–</span>}
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>

                    <section aria-label="Rotation" className="rounded-xl border border-line/[0.08] p-3 sm:p-4 space-y-3">
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                            <label htmlFor="block-size" className="text-sm font-semibold">Shift length</label>
                            <div className="flex items-center gap-2">
                                <Button size="sm" variant="outline" aria-label="Shorter shifts" onClick={() => setBlock(b => Math.max(1, b - 1))}>−</Button>
                                <input id="block-size" type="number" inputMode="numeric" min={1} max={20} value={block} onChange={e => setBlock(Math.min(20, Math.max(1, Number(e.target.value) || 1)))}
                                    className="w-16 h-10 sm:h-9 rounded-lg bg-surface border border-line/12 px-2 text-center tabular-nums text-fg" />
                                <Button size="sm" variant="outline" aria-label="Longer shifts" onClick={() => setBlock(b => Math.min(20, b + 1))}>+</Button>
                            </div>
                            <span className="text-sm text-fg-muted">matches in a row, then a break</span>
                        </div>
                        <p className="text-sm text-fg-muted">
                            Every match needs 6 scouters, one per robot. {scouting.length > 6
                                ? <>With <b className="text-fg">{scouting.length}</b> scouters, 6 work a shift of {block} match{block === 1 ? '' : 'es'} while the others rest, then they swap.</>
                                : scouting.length === 6 ? <>With exactly 6 scouters everyone works every match: there are no breaks.</>
                                : <>With only <b className="text-fg">{scouting.length}</b> scouter{scouting.length === 1 ? '' : 's'}, some robots are not scouted in every match.</>}
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2" data-testid="setup-preview">
                            {!scouting.length ? <p className="sm:col-span-2 text-sm text-fg-muted">Nobody is scouting: tap Everyone or a scouter&apos;s days.</p>
                                : !preview ? <p className="sm:col-span-2 text-sm text-fg-muted">Working out the rotation…</p>
                                : <>
                                    <Figure label="Matches per scouter" value={avgSlots !== null ? `${avgSlots}` : '–'} hint="average"
                                        sub={slotsRange ? (slotsRange[1] - slotsRange[0] <= 1 ? (slotsRange[0] === slotsRange[1] ? 'the same for everyone' : `everyone gets ${slotsRange[0]} or ${slotsRange[1]}`) : `${slotsRange[0]} to ${slotsRange[1]}: fewer for scouters who come on fewer days`) : ''} />
                                    <Figure label="Break between shifts" value={avgBreak !== null ? `${avgBreak} match${avgBreak === 1 ? '' : 'es'}` : 'none'} hint={avgBreak !== null ? 'average' : undefined}
                                        sub={avgBreak !== null ? 'longer when more scouters come' : 'add scouters to give breaks'} />
                                </>}
                        </div>
                        {preview && preview.openSlots > 0 && <p className="text-sm text-warn">{preview.openSlots} robot slots stay unscouted: add scouters or days for full coverage.</p>}
                        <div className="flex flex-wrap items-center justify-end gap-2">
                            {!s.created && <span className="text-xs text-fg-subtle">Scouters see their matches after you press it.</span>}
                            <Button variant="primary" onClick={create} loading={busy} disabled={!scouting.length || s.matchCount === 0} data-testid="create-assignments">
                                {s.created ? <><ArrowPathIcon className="w-4 h-4" /> Rebuild</> : <><SparklesIcon className="w-4 h-4" /> Create assignments</>}
                            </Button>
                        </div>
                    </section>
                    {s.matchCount === 0 && <p className="text-xs text-fg-subtle">The event has no schedule yet. Sync it or paste it on the Event page first.</p>}
                </>
            )}
        </Card>
    );
}

function Figure({ label, value, sub, hint }: { label: string; value: string; sub: string; hint?: string }) {
    return (
        <div className="rounded-lg bg-surface-2 px-3 py-2.5">
            <div className="text-[11px] uppercase tracking-wider font-semibold text-fg-muted">{label}</div>
            <div className="font-display text-xl font-bold tabular-nums">{value}{hint && <span className="ml-1.5 font-sans text-xs font-normal text-fg-subtle">{hint}</span>}</div>
            {sub && <div className="text-xs text-fg-subtle">{sub}</div>}
        </div>
    );
}

function DayCell({ on, label, onClick, text }: { on: boolean; label: string; onClick: () => void; text: string }) {
    return (
        <button type="button" aria-pressed={on} aria-label={label} onClick={onClick}
            className={clsx('focus-ring h-11 min-w-[5.5rem] rounded-xl px-2 text-xs font-semibold transition-colors cursor-pointer',
                on ? 'bg-brand/10 text-brand border border-brand/30 hover:bg-brand/15' : 'border border-dashed border-line/20 text-fg-subtle hover:border-line/40')}>
            {text}
        </button>
    );
}
