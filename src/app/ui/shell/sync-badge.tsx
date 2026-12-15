'use client';

import { ArrowPathIcon, CheckCircleIcon, CloudArrowUpIcon, ExclamationTriangleIcon, HandRaisedIcon, SignalSlashIcon } from '@heroicons/react/24/outline';
import { Pill } from '@/app/ui/primitives/pill';
import type { OutboxItem, OutboxStatus } from '@/app/lib/offline/db';

/** Sync status pill for one report or the whole queue (same anatomy as ThunderPick's SaveIndicator). */
export function SyncBadge({ status, online = true, onRetry, compact, handoff }: { status: OutboxStatus | 'queue-empty'; online?: boolean; onRetry?: () => void; compact?: boolean; handoff?: OutboxItem['handoff'] }) {
    // Waiting to upload but already handed to a lead by QR: say so (it still uploads from this phone later).
    if (status === 'pending' && handoff?.confirmedAt) {
        return <Pill tone="info" icon={CheckCircleIcon} role="status" testId="sync-status">{compact ? 'Lead has it' : 'Lead has it · uploads when online'}</Pill>;
    }
    if (status === 'pending' && handoff?.shownAt && !online) {
        return <Pill tone="warn" icon={HandRaisedIcon} role="status" testId="sync-status">{compact ? 'Shown to lead' : 'Shown to lead · not confirmed'}</Pill>;
    }
    const retry = onRetry && <button type="button" className="underline font-semibold" onClick={onRetry}>Retry</button>;
    switch (status) {
        case 'synced':
        case 'queue-empty':
            return <Pill tone="brand" icon={CheckCircleIcon} role="status" testId="sync-status">{compact ? 'Synced' : 'Synced to the team'}</Pill>;
        case 'uploading':
            return <Pill tone="muted" role="status" testId="sync-status"><ArrowPathIcon className="w-3.5 h-3.5 motion-safe:animate-spin" aria-hidden="true" />Sending…</Pill>;
        case 'pending':
            return online
                ? <Pill tone="muted" icon={CloudArrowUpIcon} role="status" testId="sync-status">{compact ? 'Pending' : 'Saved on this device · sending soon'}</Pill>
                : <Pill tone="warn" icon={SignalSlashIcon} role="status" testId="sync-status">{compact ? 'Offline' : 'Saved · will send when online'}</Pill>;
        case 'auth_required':
            return <Pill tone="warn" icon={ExclamationTriangleIcon} role="status" testId="sync-status">Sign in again to send {retry}</Pill>;
        case 'rejected':
            return <Pill tone="danger" icon={ExclamationTriangleIcon} role="alert" testId="sync-status">Needs attention {retry}</Pill>;
    }
}
