'use client';

import { ArrowPathIcon, ArrowDownTrayIcon, CloudArrowUpIcon, TrashIcon, QrCodeIcon, ClipboardDocumentCheckIcon, WrenchScrewdriverIcon } from '@heroicons/react/24/outline';
import { PageHeader, PageBody } from '@/app/ui/primitives/page-header';
import { Button, IconButton } from '@/app/ui/primitives/button';
import { Pill } from '@/app/ui/primitives/pill';
import { EmptyState } from '@/app/ui/primitives/empty-state';
import { Card } from '@/app/ui/primitives/card';
import { useConfirm } from '@/app/ui/primitives/confirm';
import { SyncBadge } from '@/app/ui/shell/sync-badge';
import { useOutbox, useWaitingPhotos } from '@/app/lib/offline/use-outbox';
import { removeOne, retryAll, retryOne } from '@/app/lib/offline/outbox';
import { useSync } from '@/app/lib/offline/use-sync';
import { useSession } from '@/app/lib/auth/use-session';
import { fmtRelative } from '@/app/lib/format';
import { useState } from 'react';
import { QrHandoffDialog } from '@/app/ui/scout/qr-handoff';
import { handoffReports } from '@/app/ui/scout/qr-codes';
import { useToast } from '@/app/ui/primitives/toast';
import { backupFileName, encodeBackup, shareOrDownload } from '@/app/lib/qr/backup-file';

export default function UploadsPage() {
    const items = useOutbox();
    const { online, syncing, syncNow, lastError } = useSync();
    const confirm = useConfirm();
    const { session } = useSession();
    const [qr, setQr] = useState<string[] | null>(null);
    const pending = items.filter(i => i.status === 'pending' || i.status === 'uploading');
    const failed = items.filter(i => i.status === 'rejected' || i.status === 'auth_required');
    const synced = items.filter(i => i.status === 'synced');
    const unsent = [...pending, ...failed];
    const photos = useWaitingPhotos();
    const toast = useToast();
    // Sent reports whose pit photos still wait (or were refused) are not finished yet.
    const photoWork = synced.filter(i => photos.has(i.id));

    /** No network and too many reports for QR codes: one small file a lead imports on Manage → Scan QR. */
    const saveBackup = async () => {
        try {
            const reports = await handoffReports(unsent.map(i => i.id), session ? { id: session.scouterId, name: session.name } : null);
            const how = await shareOrDownload(encodeBackup(reports), backupFileName());
            if (how === 'downloaded') toast({ type: 'success', message: `Backup file saved with ${reports.length} report${reports.length === 1 ? '' : 's'}. Send it to a scouting lead.` });
        } catch {
            toast({ type: 'error', message: 'Could not make the backup file. Use the QR code instead.' });
        }
    };

    return (
        <div className="flex flex-col h-full">
            <PageHeader title="Pending uploads" back={{ href: '/', label: 'Home' }}
                primary={unsent.length + photoWork.length > 0 ? <Button variant="primary" loading={syncing} onClick={async () => { await retryAll(); syncNow(); }}><ArrowPathIcon className="w-4 h-4" /> <span className="hidden sm:inline">Retry all</span><span className="sm:hidden">Retry</span></Button> : undefined}
                menuItems={unsent.length > 0 ? [
                    { label: 'Show all as QR code', icon: QrCodeIcon, onSelect: () => setQr(unsent.map(i => i.id)) },
                    { label: 'Save backup file', icon: ArrowDownTrayIcon, onSelect: saveBackup },
                ] : undefined}
            />
            <PageBody>
                <div className="max-w-3xl w-full mx-auto space-y-3">
                    <div className="flex flex-wrap gap-1.5">
                        <Pill tone={pending.length ? 'warn' : 'muted'} dot><span className="tabular-nums font-semibold text-fg">{pending.length}</span> pending</Pill>
                        <Pill tone={failed.length ? 'danger' : 'muted'} dot><span className="tabular-nums font-semibold text-fg">{failed.length}</span> need attention</Pill>
                        <Pill tone="brand" dot><span className="tabular-nums font-semibold text-fg">{synced.length}</span> synced</Pill>
                        {photoWork.length > 0 && <Pill tone="warn" dot testId="photos-waiting"><span className="tabular-nums font-semibold text-fg">{photoWork.reduce((n, i) => n + (photos.get(i.id)?.waiting ?? 0) + (photos.get(i.id)?.rejected ?? 0), 0)}</span> photos waiting</Pill>}
                        {!online && <Pill tone="warn">Offline</Pill>}
                    </div>
                    {lastError && unsent.length > 0 && <p className="text-xs text-fg-muted">Last attempt: {lastError}</p>}
                    {unsent.length > 0 && !online && (
                        <Card className="p-3 flex flex-wrap items-center gap-3" data-testid="offline-handoff">
                            <p className="text-sm text-fg-muted flex-1 min-w-[200px]">No signal. Your reports are safe on this phone and send by themselves when you walk outside, or a lead can scan them now. Many reports? Save a backup file from the menu.</p>
                            <Button variant="outline" onClick={() => setQr(unsent.map(i => i.id))}><QrCodeIcon className="w-4 h-4" /> Show all as QR code</Button>
                        </Card>
                    )}
                    {items.length === 0 && <EmptyState compact icon={CloudArrowUpIcon} title="Everything is synced" description="Reports you submit appear here until they reach the team." />}
                    {items.map(i => {
                        const foreign = i.status !== 'synced' && i.report.source !== 'qr' && !!session && i.scouterId !== undefined && i.scouterId !== session.scouterId;
                        const Icon = i.kind === 'match' ? ClipboardDocumentCheckIcon : WrenchScrewdriverIcon;
                        const ph = photos.get(i.id);
                        return (
                            <Card key={i.id} className="px-4 py-3 flex items-center gap-3" data-testid="outbox-item" data-status={i.status} data-report={i.id}>
                                <Icon className="w-5 h-5 text-fg-muted shrink-0" aria-hidden="true" />
                                <div className="min-w-0 flex-1">
                                    <div className="font-semibold truncate">{i.label}</div>
                                    <div className="text-xs text-fg-subtle">{i.kind === 'match' ? 'Match report' : 'Pit report'} · {fmtRelative(i.createdAt)}{i.lastError && i.status !== 'synced' ? ` · ${i.lastError}` : ''}</div>
                                    {ph && ph.waiting > 0 && <div className="text-xs text-fg-muted" data-testid="row-photos-waiting">{ph.waiting} photo{ph.waiting === 1 ? '' : 's'} waiting · {i.status === 'synced' ? 'sent on their own when the signal allows' : 'sent after the report'}</div>}
                                    {ph && ph.rejected > 0 && <div className="text-xs text-danger">{ph.rejected} photo{ph.rejected === 1 ? '' : 's'} refused{ph.error ? `: ${ph.error}` : ''} · <button type="button" className="focus-ring rounded-md underline font-semibold inline-flex items-center min-h-11 px-1 -my-3" onClick={() => { void retryOne(i.id).then(syncNow); }}>Retry photos</button></div>}
                                    {foreign && <div className="text-xs text-warn" data-testid="foreign-owner">Belongs to {i.scouterName ?? 'another scouter'}: sign in as them, or hand off by QR</div>}
                                </div>
                                <SyncBadge status={i.status} online={online} compact handoff={i.handoff} onRetry={() => { void retryOne(i.id).then(syncNow); }} />
                                {i.status !== 'synced' && <IconButton label="Show as QR code" size="sm" onClick={() => setQr([i.id])}><QrCodeIcon className="w-4 h-4" /></IconButton>}
                                <IconButton label={`Delete ${i.label}`} size="sm" variant="danger" onClick={async () => { if (await confirm({ title: 'Delete this report?', message: i.status === 'synced' ? (ph ? 'The report stays on the team server, but its photos that are still waiting on this phone will be lost.' : 'It stays on the team server; this only clears it from this phone.') : 'It has not reached the team yet and will be lost.', confirmLabel: 'Delete', danger: true })) removeOne(i.id); }}>
                                    <TrashIcon className="w-4 h-4" />
                                </IconButton>
                            </Card>
                        );
                    })}
                </div>
            </PageBody>
            {qr && <QrHandoffDialog ids={qr} onClose={() => setQr(null)} />}
        </div>
    );
}
