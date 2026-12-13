'use client';

import { useCallback, useEffect, useState } from 'react';
import { ArrowDownTrayIcon, ClipboardDocumentIcon, ArrowTopRightOnSquareIcon, ExclamationTriangleIcon } from '@heroicons/react/24/outline';
import { PageHeader, PageBody } from '@/app/ui/primitives/page-header';
import { Button } from '@/app/ui/primitives/button';
import { Card, CardLabel } from '@/app/ui/primitives/card';
import { SegmentedControl } from '@/app/ui/primitives/segmented-control';
import { Switch } from '@/app/ui/primitives/switch';
import { SkeletonRows } from '@/app/ui/primitives/skeleton';
import { useToast } from '@/app/ui/primitives/toast';
import { EventChip } from '@/app/ui/shell/event-chip';
import { NoEvent } from '@/app/ui/shell/no-event';
import { api, ApiError } from '@/app/lib/client-api';
import type { EventSummary } from '@/app/lib/types';
import type { StatMode } from '@/app/lib/analytics/aggregate';

type Preview = { event: EventSummary; headers: string[]; rows: (number | string)[][]; teamCount: number; unmapped: string[] };
const PICKLIST_URL = process.env.NEXT_PUBLIC_PICKLIST_URL ?? 'https://quick-pick-psi.vercel.app';

export function ExportAdmin() {
    const toast = useToast();
    const [mode, setMode] = useState<StatMode>('mean');
    const [extended, setExtended] = useState(false);
    const [preview, setPreview] = useState<Preview | null>(null);
    const [noEvent, setNoEvent] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const load = useCallback(async () => {
        try { setPreview(await api<Preview>(`/api/export/preview?mode=${mode}&extended=${extended ? 1 : 0}`)); setError(null); }
        catch (e) { if (e instanceof ApiError && e.reason === 'no_event') setNoEvent(true); else setError((e as Error).message); }
    }, [mode, extended]);
    useEffect(() => { load(); }, [load]);
    const q = `mode=${mode}&extended=${extended ? 1 : 0}${preview?.event.isDemo ? '&includeDemo=1' : ''}`;
    const copyTsv = async () => {
        const res = await fetch(`/api/export/picklist.csv?${q}&format=tsv`);
        if (!res.ok) { toast({ type: 'error', message: 'Export failed' }); return; }
        await navigator.clipboard.writeText(await res.text());
        toast({ type: 'success', message: 'Copied. Paste it into ThunderPick → Paste data.' });
    };
    return (
        <div className="flex flex-col h-full">
            <PageHeader title="Export for ThunderPick" back={{ href: '/admin', label: 'Manage' }} status={<EventChip event={preview?.event} />}
                primary={<a href={`/api/export/picklist.csv?${q}`} className="focus-ring inline-flex items-center gap-2 h-10 px-4 rounded-lg bg-brand text-on-brand font-semibold text-sm hover:bg-[#3ad571]" download><ArrowDownTrayIcon className="w-4 h-4" /> <span className="hidden sm:inline">Download CSV</span><span className="sm:hidden">CSV</span></a>} />
            <PageBody>
                <div className="max-w-6xl w-full mx-auto space-y-3">
                    {noEvent && <NoEvent />}
                    {!noEvent && (
                        <>
                            <Card className="p-4 space-y-3">
                                <div className="flex flex-wrap items-center gap-3">
                                    <div><CardLabel>Statistic per team</CardLabel><SegmentedControl className="mt-1.5" label="Statistic" value={mode} onChange={setMode} options={[{ value: 'mean', label: 'Average' }, { value: 'ema', label: 'Recent' }, { value: 'capability', label: 'Ceiling' }]} /></div>
                                    <div className="sm:ml-auto w-full sm:w-72"><Switch label="Extra columns" hint="teleop fuel, points, matches" checked={extended} onChange={setExtended} /></div>
                                </div>
                                <div className="flex flex-wrap gap-2">
                                    <Button variant="outline" onClick={copyTsv}><ClipboardDocumentIcon className="w-4 h-4" /> Copy as TSV</Button>
                                    <a href={PICKLIST_URL} target="_blank" rel="noopener" className="focus-ring inline-flex items-center gap-2 h-10 px-4 rounded-lg border border-line/15 text-sm font-semibold hover:bg-surface-3"><ArrowTopRightOnSquareIcon className="w-4 h-4" /> Open ThunderPick</a>
                                </div>
                                <p className="text-xs text-fg-subtle">The 27 columns match ThunderPick&apos;s 2026 import exactly, so its summary cards (best pick, best auto, most reliable) work out of the box. Ratings fall back to the pit rating when no match report rated them.</p>
                                {preview?.event.isDemo && <p className="text-xs text-violet-300">Demo event: the export contains simulated data.</p>}
                            </Card>
                            {error && <div role="alert" className="rounded-xl border border-danger/30 bg-danger/[0.07] px-4 py-3 text-sm text-red-400">{error}</div>}
                            {preview && preview.unmapped.length > 0 && (
                                <div role="alert" className="rounded-xl border border-warn/30 bg-warn/[0.07] px-4 py-3 text-sm flex items-start gap-2">
                                    <ExclamationTriangleIcon className="w-5 h-5 text-warn shrink-0" />
                                    <span><strong>Unmapped external keys:</strong> {preview.unmapped.join(', ')}. These columns export blank until the key names in the season&apos;s external map are confirmed against a live sync.</span>
                                </div>
                            )}
                            {!preview && !error && <SkeletonRows rows={6} height={40} />}
                            {preview && (
                                <Card className="overflow-auto">
                                    <table className="min-w-full text-xs" data-testid="export-preview">
                                        <thead><tr className="h-10 bg-surface-2 text-[11px] uppercase tracking-wider text-fg-muted">{preview.headers.map(h => <th key={h} className="px-2 text-left whitespace-nowrap">{h}</th>)}</tr></thead>
                                        <tbody>{preview.rows.map((r, i) => <tr key={i} className="h-9 border-t border-line/[0.06]">{r.map((c, j) => <td key={j} className="px-2 tabular-nums whitespace-nowrap">{c === '' ? <span className="text-fg-subtle">–</span> : String(c)}</td>)}</tr>)}</tbody>
                                    </table>
                                    <p className="px-3 py-2 text-[11px] text-fg-subtle">First {preview.rows.length} of {preview.teamCount} teams.</p>
                                </Card>
                            )}
                        </>
                    )}
                </div>
            </PageBody>
        </div>
    );
}
