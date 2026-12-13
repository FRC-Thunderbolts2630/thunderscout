'use client';

import { useEffect, useState } from 'react';
import clsx from 'clsx';
import { AdjustmentsHorizontalIcon } from '@heroicons/react/24/outline';
import { PageHeader, PageBody } from '@/app/ui/primitives/page-header';
import { Dialog } from '@/app/ui/primitives/dialog';
import { SkeletonRows } from '@/app/ui/primitives/skeleton';
import { EmptyState } from '@/app/ui/primitives/empty-state';
import { EventChip } from '@/app/ui/shell/event-chip';
import { NoEvent } from '@/app/ui/shell/no-event';
import { HeatTable } from '@/app/ui/table/heat-table';
import { api, ApiError } from '@/app/lib/client-api';
import type { SprResult, SprRow } from '@/app/lib/analytics/spr';
import type { EventSummary } from '@/app/lib/types';
import { fmtNum, fmtInt } from '@/app/lib/format';

type Data = SprResult & { event: EventSummary; metric: string };

export function SprAdmin() {
    const [data, setData] = useState<Data | null>(null);
    const [noEvent, setNoEvent] = useState(false);
    const [open, setOpen] = useState<SprRow | null>(null);
    useEffect(() => { api<Data>('/api/admin/spr').then(setData).catch(e => { if (e instanceof ApiError && e.reason === 'no_event') setNoEvent(true); }); }, []);
    return (
        <div className="flex flex-col h-full">
            <PageHeader title="Scouter accuracy (SPR)" back={{ href: '/admin', label: 'Manage' }} status={<EventChip event={data?.event} />} />
            <PageBody>
                <div className="max-w-4xl w-full mx-auto flex flex-col gap-3 min-h-0 flex-1">
                    {noEvent && <NoEvent />}
                    {!noEvent && !data && <SkeletonRows rows={8} />}
                    {data && data.rows.length === 0 && <EmptyState compact icon={AdjustmentsHorizontalIcon} title="Nothing to rate yet" description="SPR needs played matches with official scores and all three robots of an alliance scouted." />}
                    {data && data.rows.length > 0 && (
                        <>
                            <p className="text-sm text-fg-muted">For every alliance where all three robots were scouted, the gap between scouted points and the official score (minus fouls) is attributed to the scouters by least squares. <strong className="text-fg">Lower is better.</strong> {data.skipped > 0 && `${data.skipped} alliance(s) skipped for missing reports.`}</p>
                            <HeatTable ariaLabel="Scouter performance" rows={data.rows} rowKey={r => r.scouterId} defaultSort={{ key: 'spr', dir: 'asc' }} onRowClick={setOpen} rowTestId="spr-row" rowData={r => ({ scouter: r.name })}
                                columns={[
                                    { key: 'name', label: 'Scouter', heat: false, align: 'left', value: r => <span className={clsx(r.alliances < 3 && 'text-fg-muted')}>{r.name}{r.alliances < 3 && <span className="ml-1 text-[11px] text-fg-subtle">(few matches)</span>}</span>, sortValue: r => r.name },
                                    { key: 'alliances', label: 'Alliances', heat: false, value: r => r.alliances, format: fmtInt },
                                    { key: 'meanAbsErr', label: 'Avg error', lowerIsBetter: true, value: r => r.meanAbsErr, format: fmtNum },
                                    { key: 'spr', label: 'SPR', lowerIsBetter: true, value: r => r.spr, format: fmtNum },
                                ]} />
                        </>
                    )}
                </div>
            </PageBody>
            {open && data && (
                <Dialog title={`${open.name} · SPR ${fmtNum(open.spr)}`} description={`${open.alliances} alliances · average error ${fmtNum(open.meanAbsErr)} points`} onClose={() => setOpen(null)} size="md">
                    <table className="w-full text-sm mb-3">
                        <thead><tr className="h-9 text-[11px] uppercase tracking-wider text-fg-muted"><th className="text-left px-2">Match</th><th className="text-right px-2">Official</th><th className="text-right px-2">Scouted</th><th className="text-right px-2">Δ</th><th className="text-left px-2">With</th></tr></thead>
                        <tbody>
                            {data.alliances.filter(a => a.scouters.some(s => s.id === open.scouterId)).map(a => (
                                <tr key={`${a.matchKey}-${a.alliance}`} className="h-9 border-t border-line/[0.06]">
                                    <td className="px-2 font-semibold">{a.matchKey.split('_').pop()?.toUpperCase()} <span className={a.alliance === 'red' ? 'text-danger' : 'text-info'}>{a.alliance}</span></td>
                                    <td className="px-2 text-right tabular-nums">{fmtInt(a.official)}</td>
                                    <td className="px-2 text-right tabular-nums">{fmtInt(a.scouted)}</td>
                                    <td className={clsx('px-2 text-right tabular-nums font-semibold', a.errDiff > 15 ? 'text-danger' : a.errDiff > 6 ? 'text-warn' : 'text-brand')}>{fmtInt(a.errDiff)}</td>
                                    <td className="px-2 text-fg-muted truncate max-w-[10rem]">{a.scouters.filter(s => s.id !== open.scouterId).map(s => s.name).join(', ')}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </Dialog>
            )}
        </div>
    );
}
