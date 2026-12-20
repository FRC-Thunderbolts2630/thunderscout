'use client';

import { useEffect, useState } from 'react';
import { ArrowPathIcon } from '@heroicons/react/24/outline';
import { Dialog } from '@/app/ui/primitives/dialog';
import { Button } from '@/app/ui/primitives/button';
import { encodeReports } from '@/app/lib/qr/payload';
import type { ReportInput } from '@/app/lib/types';
import { QrCodes } from './qr-codes';

/**
 * The phone refused to store a finished report (storage full, private browsing). The report only lives
 * in this open form now, so it is shown as a QR code straight from memory: a lead can still take it.
 */
export function SaveFailedDialog({ report, author, retrying, onRetry, onClose }: {
    report: ReportInput; author: { id: number; name: string }; retrying?: boolean; onRetry: () => void; onClose: () => void;
}) {
    const [chunks, setChunks] = useState<string[] | null>(null);
    useEffect(() => {
        let cancelled = false;
        const relayed: ReportInput = { ...report, source: 'qr', scouter: author, ...(report.kind === 'pit' ? { photos: [] } : {}) } as ReportInput;
        encodeReports([relayed]).then(c => { if (!cancelled) setChunks(c); }).catch(() => { if (!cancelled) setChunks([]); });
        return () => { cancelled = true; };
    }, [report, author.id, author.name]); // eslint-disable-line react-hooks/exhaustive-deps

    return (
        <Dialog title="Could not save on this phone" size="sm" onClose={onClose}
            description="The phone's storage refused the report (it may be full). Your answers are still in the form: keep this page open."
            footer={<><Button variant="ghost" onClick={onClose}>Back to the form</Button><Button variant="primary" loading={retrying} onClick={onRetry}><ArrowPathIcon className="w-4 h-4" /> Try again</Button></>}>
            <div className="pb-3 space-y-3" data-testid="save-failed">
                <p className="text-sm text-fg-muted">Or hand it to a scouting lead now: they scan this on Manage → Scan QR.</p>
                {chunks && chunks.length === 0
                    ? <p role="alert" className="text-sm text-warn">Could not make the QR code. Free some space on the phone and try again.</p>
                    : <QrCodes chunks={chunks} label="Report QR code" />}
            </div>
        </Dialog>
    );
}
