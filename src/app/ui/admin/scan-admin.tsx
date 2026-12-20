'use client';

import { useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowUpTrayIcon, CloudArrowUpIcon } from '@heroicons/react/24/outline';
import { PageHeader, PageBody } from '@/app/ui/primitives/page-header';
import { Card, CardLabel } from '@/app/ui/primitives/card';
import { Button } from '@/app/ui/primitives/button';
import { Pill } from '@/app/ui/primitives/pill';
import { useToast } from '@/app/ui/primitives/toast';
import { SyncBadge } from '@/app/ui/shell/sync-badge';
import { QrScanner } from '@/app/ui/scout/qr-scanner';
import { QrCodes } from '@/app/ui/scout/qr-codes';
import { ChunkCollector, encodeAck, parseChunk, parseAck } from '@/app/lib/qr/payload';
import { parseBackup } from '@/app/lib/qr/backup-file';
import { db } from '@/app/lib/offline/db';
import { enqueue } from '@/app/lib/offline/outbox';
import { useSync } from '@/app/lib/offline/use-sync';
import type { ReportInput } from '@/app/lib/types';

/** "QR · Dana · QM14 · red2 · 1690" */
const MAX_ACK_IDS = 40;

export const qrLabel = (r: ReportInput) =>
    ['QR', r.scouter?.name ?? 'unknown scouter', r.kind === 'match' ? `${r.matchKey.split('_').pop()?.toUpperCase()} · ${r.station} · ${r.teamNumber}` : `Pit · ${r.teamNumber}`].join(' · ');

/**
 * Lead's phone: scan QR codes from scouters with no signal. Each report goes into this phone's own
 * outbox (it survives a reload and uploads when the lead has signal), and a confirmation code is shown
 * back so the scouter's phone knows the lead has it. Works with no signal on either phone.
 */
export function ScanAdmin() {
    const toast = useToast();
    const { online, syncNow, syncing } = useSync();
    const collector = useRef(new ChunkCollector());
    const seen = useRef(new Set<string>());
    const [hint, setHint] = useState<string | null>(null);
    const [progress, setProgress] = useState<{ have: number; total: number } | null>(null);
    const [ackIds, setAckIds] = useState<string[] | null>(null);

    // Every QR-relayed report on this phone from the last day (survives a reload), newest first.
    const ordered = useLiveQuery(async () => {
        const since = new Date(Date.now() - 24 * 3600_000).toISOString();
        const rows = await db().outbox.where('createdAt').above(since).and(r => r.report.source === 'qr').toArray();
        return rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    }, [], []) ?? [];
    const ackChunks = useMemo(() => (ackIds ? [encodeAck(ackIds)] : null), [ackIds]);

    const handleText = async (text: string) => {
        if (seen.current.has(text)) return;
        seen.current.add(text);
        const chunk = parseChunk(text);
        if (!chunk) {
            setHint(parseAck(text) ? 'That is a confirmation code: scouters scan it, not leads.' : 'That is not a ThunderScout report code.');
            seen.current.delete(text);
            return;
        }
        setHint(null);
        const p = collector.current.add(chunk);
        setProgress({ have: p.have, total: p.total });
        if (!collector.current.isComplete(chunk.setId, chunk.total)) return;
        let reports: ReportInput[];
        try { reports = await collector.current.decode(chunk.setId, chunk.total); }
        catch { setHint('Could not read that code set; ask the scouter to show it again.'); setProgress(null); return; }
        await receive(reports);
    };

    /** Keep relayed reports in this phone's outbox, credited to their authors, and upload when possible. */
    const receive = async (reports: ReportInput[]) => {
        for (const r of reports) {
            const relayed = { ...r, source: 'qr' } as ReportInput;
            await enqueue(relayed, qrLabel(relayed), r.scouter ?? null);
        }
        // The confirmation is one QR code: with a big import it would not fit, and the file is proof enough.
        setAckIds(reports.length <= MAX_ACK_IDS ? reports.map(r => r.id) : null);
        setProgress(null);
        try { navigator.vibrate?.(30); } catch { /* ignore */ }
        toast({ type: 'success', message: `${reports.length} report${reports.length === 1 ? '' : 's'} received${online ? '' : ': they upload when this phone has signal'}.` });
        void syncNow();
    };

    /** A scouter's backup file (Uploads → Save backup file), sent over AirDrop, Nearby Share or a cable. */
    const importFile = async (file: File | undefined) => {
        if (!file) return;
        const reports = parseBackup(await file.text().catch(() => ''));
        if (!reports) { setHint('That file is not a ThunderScout backup. Ask the scouter for the file from Uploads → Save backup file.'); return; }
        setHint(null);
        try { await receive(reports); }
        catch { setHint('Could not store the reports from that file on this phone.'); }
    };

    const unsent = ordered.filter(r => r.status !== 'synced').length;

    return (
        <div className="flex flex-col h-full">
            <PageHeader title="Scan QR handoff" back={{ href: '/admin', label: 'Manage' }} />
            <PageBody>
                <div className="max-w-xl w-full mx-auto space-y-3">
                    <QrScanner onText={handleText} prompt="Point the camera at the scouter's screen. Multi-code sets are collected automatically."
                        overlay={progress && <Pill tone="info">Code {progress.have} of {progress.total}</Pill>} pastePlaceholder="TS|abc123|1/1|…" />
                    {progress && <p className="text-sm text-fg-muted" role="status" data-testid="scan-progress">Code {progress.have} of {progress.total} scanned. Keep pointing at the scouter&apos;s screen.</p>}
                    {hint && <p role="alert" className="text-sm text-warn">{hint}</p>}
                    <label className="focus-within:ring-2 ring-brand/70 flex items-center justify-center gap-2 h-11 rounded-xl border border-line/[0.12] bg-surface text-sm font-semibold cursor-pointer hover:bg-surface-2">
                        <ArrowUpTrayIcon className="w-5 h-5" aria-hidden="true" /> Import a backup file
                        <input type="file" accept=".json,application/json" className="sr-only" data-testid="import-backup" onChange={e => { void importFile(e.target.files?.[0]); e.target.value = ''; }} />
                    </label>

                    {ackChunks && (
                        <Card className="p-4 space-y-2" data-testid="ack-card">
                            <CardLabel>Confirmation for the scouter</CardLabel>
                            <p className="text-sm text-fg-muted">Saved on this phone. Let the scouter scan this so their phone shows &quot;Lead has it&quot;.</p>
                            <div className="max-w-[240px] mx-auto"><QrCodes chunks={ackChunks} label="Confirmation QR code" /></div>
                        </Card>
                    )}

                    <Card className="p-4 space-y-2">
                        <div className="flex items-center justify-between">
                            <CardLabel>Received</CardLabel>
                            <Pill tone={ordered.length ? 'brand' : 'muted'} testId="received-count">{ordered.length} report{ordered.length === 1 ? '' : 's'}</Pill>
                        </div>
                        {ordered.length > 0 && (
                            <ul className="text-sm divide-y divide-line/[0.06]">
                                {ordered.map(r => (
                                    <li key={r.id} className="py-1.5 flex items-center justify-between gap-2" data-testid="received-item" data-status={r.status}>
                                        <span className="truncate">{r.label.replace(/^QR · /, '')}</span>
                                        <SyncBadge status={r.status} online={online} compact />
                                    </li>
                                ))}
                            </ul>
                        )}
                        <p className="text-xs text-fg-subtle">Received reports are kept on this phone and upload by themselves when it has signal. They are credited to the scouter who wrote them.</p>
                        <Button variant="primary" className="w-full" disabled={unsent === 0 || !online} loading={syncing} onClick={() => void syncNow()}>
                            <CloudArrowUpIcon className="w-5 h-5" /> {online ? 'Send now' : 'No signal: sends when back online'}
                        </Button>
                    </Card>
                </div>
            </PageBody>
        </div>
    );
}
