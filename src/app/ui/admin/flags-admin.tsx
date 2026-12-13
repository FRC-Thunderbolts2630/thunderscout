'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { FlagIcon, CheckIcon, TrashIcon } from '@heroicons/react/24/outline';
import { gameForYear } from '@/game';
import { PageHeader, PageBody } from '@/app/ui/primitives/page-header';
import { Button } from '@/app/ui/primitives/button';
import { Card } from '@/app/ui/primitives/card';
import { Tag } from '@/app/ui/primitives/pill';
import { SegmentedControl } from '@/app/ui/primitives/segmented-control';
import { SkeletonRows } from '@/app/ui/primitives/skeleton';
import { EmptyState } from '@/app/ui/primitives/empty-state';
import { useToast } from '@/app/ui/primitives/toast';
import { useConfirm } from '@/app/ui/primitives/confirm';
import { EventChip } from '@/app/ui/shell/event-chip';
import { NoEvent } from '@/app/ui/shell/no-event';
import { ReportDialog } from '@/app/ui/analytics/team-detail';
import { TeamChip } from '@/app/ui/scout/team-chip';
import { api, ApiError } from '@/app/lib/client-api';
import type { EventSummary, MatchReport } from '@/app/lib/types';
import { fmtRelative } from '@/app/lib/format';

type Filter = 'flagged' | 'void' | 'all';

export function FlagsAdmin() {
    const toast = useToast();
    const confirm = useConfirm();
    const [event, setEvent] = useState<EventSummary | null>(null);
    const [reports, setReports] = useState<MatchReport[] | null>(null);
    const [noEvent, setNoEvent] = useState(false);
    const [filter, setFilter] = useState<Filter>('flagged');
    const [open, setOpen] = useState<MatchReport | null>(null);
    const load = useCallback(async () => {
        try {
            const { event } = await api<{ event: EventSummary | null }>('/api/events/active');
            if (!event) { setNoEvent(true); return; }
            setEvent(event);
            const res = await api<{ reports: MatchReport[] }>(`/api/reports?event=${event.id}${filter === 'all' ? '' : `&status=${filter}`}`);
            setReports(res.reports.sort((a, b) => b.receivedAt.localeCompare(a.receivedAt)));
        } catch (e) { toast({ type: 'error', message: (e as Error).message }); }
    }, [filter, toast]);
    useEffect(() => { load(); }, [load]);
    const game = useMemo(() => (event ? gameForYear(event.year) : null), [event]);

    const patch = async (r: MatchReport, body: { status?: 'submitted' | 'void' | 'flagged'; flagReason?: string | null }) => {
        try { await api(`/api/admin/reports/${r.id}`, { method: 'PUT', body: { version: r.version, ...body } }); setOpen(null); load(); }
        catch (e) { toast({ type: 'error', message: e instanceof ApiError ? e.message : 'Update failed' }); }
    };
    const label = (r: MatchReport) => r.flagReason === 'duplicate_slot' ? 'Duplicate slot' : r.flagReason === 'team_mismatch' ? 'Team mismatch' : r.flagReason === 'manual' ? 'Manual' : r.flags[0] ? 'Rule' : 'Flagged';

    return (
        <div className="flex flex-col h-full">
            <PageHeader title="Flagged reports" back={{ href: '/admin', label: 'Manage' }} status={<EventChip event={event} />} />
            <PageBody>
                <div className="max-w-4xl w-full mx-auto space-y-3">
                    {noEvent && <NoEvent />}
                    {!noEvent && (
                        <>
                            <SegmentedControl label="Filter" value={filter} onChange={setFilter} options={[{ value: 'flagged', label: 'Open' }, { value: 'void', label: 'Voided' }, { value: 'all', label: 'All reports' }]} />
                            {!reports && <SkeletonRows rows={6} height={64} />}
                            {reports && reports.length === 0 && <EmptyState compact icon={FlagIcon} title="Nothing to review" description="Reports get flagged when two scouters cover the same robot, the team does not match the schedule, or a value looks unusual." />}
                            {reports?.map(r => (
                                <Card key={r.id} className="px-4 py-3 flex items-center gap-3" data-testid="flag-item" data-report={r.id}>
                                    <Tag tone={r.status === 'void' ? 'muted' : r.flagReason ? 'warn' : 'info'}>{r.status === 'void' ? 'Voided' : label(r)}</Tag>
                                    <div className="min-w-0 flex-1">
                                        <div className="flex items-center gap-2 font-semibold"><span>{r.matchKey.split('_').pop()?.toUpperCase()}</span><TeamChip team={r.teamNumber} alliance={r.alliance} size="sm" /><span className="text-fg-muted font-normal text-sm">{r.scouterName}</span></div>
                                        <div className="text-xs text-fg-subtle truncate">{r.flags.join(' · ') || r.flagReason?.replace('_', ' ') || 'ok'} · {fmtRelative(r.receivedAt)}{r.source !== 'device' ? ` · ${r.source}` : ''}</div>
                                    </div>
                                    <Button size="sm" variant="outline" onClick={() => setOpen(r)}>Open</Button>
                                </Card>
                            ))}
                        </>
                    )}
                </div>
            </PageBody>
            {open && game && (
                <ReportDialog report={open} game={game} label={open.matchKey.split('_').pop()?.toUpperCase() ?? open.matchKey} onClose={() => setOpen(null)}
                    actions={<>
                        {open.status !== 'void' && <Button variant="danger" onClick={async () => { if (await confirm({ title: 'Void this report?', message: 'It is excluded from every statistic. You can restore it later.', confirmLabel: 'Void', danger: true })) patch(open, { status: 'void' }); }}><TrashIcon className="w-4 h-4" /> Void</Button>}
                        {open.status !== 'submitted' && <Button variant="primary" onClick={() => patch(open, { status: 'submitted', flagReason: null })}><CheckIcon className="w-4 h-4" /> {open.status === 'void' ? 'Restore' : 'Resolve: keep it'}</Button>}
                    </>} />
            )}
        </div>
    );
}
