'use client';

import Link from 'next/link';
import { useState } from 'react';
import clsx from 'clsx';
import { ArrowPathIcon, ScaleIcon, UserMinusIcon, UserGroupIcon, TableCellsIcon, ChartBarIcon, QrCodeIcon } from '@heroicons/react/24/outline';
import { PageHeader, PageBody } from '@/app/ui/primitives/page-header';
import { Card, CardLabel, TileLink } from '@/app/ui/primitives/card';
import { Button } from '@/app/ui/primitives/button';
import { Tag, type PillTone } from '@/app/ui/primitives/pill';
import { SkeletonRows } from '@/app/ui/primitives/skeleton';
import { EmptyState } from '@/app/ui/primitives/empty-state';
import { useToast } from '@/app/ui/primitives/toast';
import { useConfirm } from '@/app/ui/primitives/confirm';
import { EventChip } from '@/app/ui/shell/event-chip';
import { NoEvent } from '@/app/ui/shell/no-event';
import { api } from '@/app/lib/client-api';
import { coveragePct, useBoard, type BoardRow } from '@/app/lib/hooks/use-board';
import { stationShort } from '@/app/lib/types';
import { fmtTime } from '@/app/lib/format';

const ORDER: Record<BoardRow['status'], number> = { now: 0, soon: 1, break: 2, done: 3, none: 4 };
const STATUS: Record<BoardRow['status'], { label: string; tone: PillTone }> = {
    now: { label: 'Scouting now', tone: 'brand' }, soon: { label: 'Up next', tone: 'warn' }, break: { label: 'On a break', tone: 'info' },
    done: { label: 'Finished', tone: 'muted' }, none: { label: 'Not assigned', tone: 'subtle' },
};
const away = (r: BoardRow) => (r.minutesAway !== null ? `${r.minutesAway} min` : `${r.matchesAway} match${r.matchesAway === 1 ? '' : 'es'}`);

/** Lead scouter home and /admin/board: who scouts now, who rests and for how long, what is missing. */
export function LeadHome({ back }: { back?: boolean }) {
    const toast = useToast();
    const confirm = useConfirm();
    const { data, noEvent, error, refresh } = useBoard();
    const [busy, setBusy] = useState(false);
    const pct = data ? coveragePct(data.totals) : null;

    const rebalance = async () => {
        if (!data) return;
        setBusy(true);
        try {
            const r = await api<{ assigned: number; matches: number; scouters: number; openSlots: number }>('/api/admin/assignments/rebalance', { body: { eventId: data.event.id } });
            toast({ type: r.openSlots ? 'info' : 'success', message: `${r.assigned} slots over ${r.matches} matches shared by ${r.scouters} scouters${r.openSlots ? ` · ${r.openSlots} slots left open (not enough scouters)` : ''}.` });
            await refresh();
        } catch (e) { toast({ type: 'error', message: (e as Error).message }); }
        finally { setBusy(false); }
    };

    const notHere = async (r: BoardRow) => {
        if (!data) return;
        if (!(await confirm({ title: `${r.name} is not here today?`, message: 'Their remaining matches today are shared among the other scouters.', confirmLabel: 'Not here today' }))) return;
        try {
            const res = await api<{ rebuild: { ran: boolean; summary: string } }>('/api/admin/availability', { method: 'PUT', body: { eventId: data.event.id, scouterId: r.scouterId, addDayOff: data.today } });
            toast({ type: 'success', message: res.rebuild.ran ? `Updated: ${res.rebuild.summary}.` : `${r.name} marked off today.` });
            await refresh();
        } catch (e) { toast({ type: 'error', message: (e as Error).message }); }
    };

    const rows = [...(data?.rows ?? [])].sort((a, b) => ORDER[a.status] - ORDER[b.status] || a.matchesAway - b.matchesAway || a.name.localeCompare(b.name));
    return (
        <div className="flex flex-col h-full">
            <PageHeader title="Scouting board" back={back ? { href: '/admin', label: 'Manage' } : undefined} status={<EventChip event={data?.event} />}
                primary={data && !data.created
                    ? <Link href="/admin/assignments"><Button variant="primary"><ScaleIcon className="w-4 h-4" /> <span className="hidden sm:inline">Set up assignments</span><span className="sm:hidden">Set up</span></Button></Link>
                    : <Button variant="primary" onClick={rebalance} loading={busy} disabled={!data}><ScaleIcon className="w-4 h-4" /> <span className="hidden sm:inline">Rebuild now</span><span className="sm:hidden">Rebuild</span></Button>}
                menuItems={[{ label: 'Refresh', icon: ArrowPathIcon, onSelect: refresh }]} />
            <PageBody>
                <div className="max-w-5xl w-full mx-auto grid lg:grid-cols-[1fr_320px] gap-4">
                    <div className="space-y-4 min-w-0">
                        {noEvent && <NoEvent />}
                        {error && <div role="alert" className="rounded-xl border border-danger/30 bg-danger/[0.07] px-4 py-3 text-sm text-red-400">{error}</div>}
                        {!data && !noEvent && !error && <SkeletonRows rows={6} height={56} />}
                        {data && (
                            <>
                                <div className="grid grid-cols-3 gap-3" data-testid="board-totals">
                                    <Stat label="Coverage" value={pct === null ? '–' : `${pct}%`} tone={pct !== null && pct < 90 ? 'text-warn' : 'text-brand'} sub={`${data.totals.played} played`} />
                                    <Stat label="Missing" value={String(data.totals.missing)} tone={data.totals.missing ? 'text-danger' : 'text-fg'} sub="played matches" />
                                    <Stat label="Scouting today" value={String(data.totals.present)} tone="text-fg" sub={data.current ? `Field on ${data.current}` : 'Field is idle'} />
                                </div>
                                <Card as="section" className="overflow-hidden divide-y divide-line/[0.06]">
                                    <div className="px-4 pt-3 pb-2">
                                        <CardLabel>Scouters</CardLabel>
                                        {!data.created && <p className="mt-1 text-sm text-warn">Assignments are not created yet. Pick the scouts and create them on the Assignments page.</p>}
                                        {data.lastChange && <p className="mt-1 text-xs text-fg-subtle" data-testid="board-last-change">Last update {fmtTime(data.lastChange.at, data.event.timezone)} · {data.lastChange.message}</p>}
                                    </div>
                                    {rows.length === 0 && <EmptyState compact icon={UserGroupIcon} title="No scouters at the event yet" description="Add users and mark them present on the Users page." />}
                                    {rows.map(r => (
                                        <div key={r.scouterId} data-testid="board-row" data-scouter={r.name} className={clsx('flex items-center gap-3 px-4 min-h-14 py-2', !r.present && 'opacity-60')}>
                                            <div className="min-w-0 flex-1">
                                                <div className="font-medium truncate">{r.name}</div>
                                                <div className="text-xs text-fg-muted truncate">
                                                    {r.status === 'now' && r.next && <>{r.next.label} · {stationShort(r.next.station)} · team {r.next.team}</>}
                                                    {(r.status === 'soon' || r.status === 'break') && r.next && <>Back in {away(r)} · {r.next.label} · {stationShort(r.next.station)}</>}
                                                    {r.status === 'done' && 'No more matches today'}
                                                    {r.status === 'none' && (!r.present ? 'Not scouting today' : data.created ? 'No matches left today' : 'Assignments not created yet')}
                                                </div>
                                            </div>
                                            <div className="text-right text-xs text-fg-muted tabular-nums shrink-0">
                                                <div><span className="text-fg font-semibold">{r.done + r.covered}</span> done</div>
                                                {r.missed > 0 ? <div className="text-danger">{r.missed} missed</div> : <div>{r.upcoming} to go</div>}
                                            </div>
                                            <Tag tone={STATUS[r.status].tone} className="shrink-0">{STATUS[r.status].label}</Tag>
                                            {r.present && r.status !== 'done' && (
                                                <Button size="sm" variant="ghost" onClick={() => notHere(r)} aria-label={`${r.name} is not here today`} title="Not here today: their matches go to the others">
                                                    <UserMinusIcon className="w-4 h-4" />
                                                </Button>
                                            )}
                                        </div>
                                    ))}
                                </Card>
                            </>
                        )}
                    </div>
                    <aside className="space-y-3">
                        {data && (
                            <Card className="p-4 space-y-2" as="section">
                                <CardLabel>Missing reports</CardLabel>
                                {data.missing.length === 0 ? <p className="text-sm text-fg-muted">Every played slot has a report.</p> : (
                                    <ul className="space-y-1.5 text-sm">
                                        {data.missing.map(m => (
                                            <li key={`${m.matchKey}:${m.station}`} className="flex items-center justify-between gap-2">
                                                <span className="truncate">{m.match} · {stationShort(m.station)} · {m.team ?? ''}</span>
                                                <span className="text-xs text-fg-subtle truncate">{m.assigned ?? 'nobody'}</span>
                                            </li>
                                        ))}
                                    </ul>
                                )}
                                <Link href="/admin/coverage" className="focus-ring inline-flex items-center min-h-10 text-xs text-brand font-semibold hover:underline rounded-md">Open coverage</Link>
                            </Card>
                        )}
                        <div className="grid grid-cols-2 gap-2">
                            <TileLink href="/admin/scouters" icon={UserGroupIcon} title="Users" className="p-3" accent="info" />
                            <TileLink href="/admin/assignments" icon={TableCellsIcon} title="Assignments" className="p-3" accent="info" />
                            <TileLink href="/admin/coverage" icon={ChartBarIcon} title="Coverage" className="p-3" accent="violet" />
                            <TileLink href="/admin/scan" icon={QrCodeIcon} title="Scan QR" className="p-3" accent="warn" />
                        </div>
                    </aside>
                </div>
            </PageBody>
        </div>
    );
}

function Stat({ label, value, sub, tone }: { label: string; value: string; sub: string; tone: string }) {
    return (
        <Card className="p-3 sm:p-4">
            <CardLabel className="truncate">{label}</CardLabel>
            <div className={clsx('mt-1 font-display text-2xl sm:text-3xl font-extrabold tabular-nums', tone)}>{value}</div>
            <div className="text-[11px] sm:text-xs text-fg-subtle leading-tight">{sub}</div>
        </Card>
    );
}
