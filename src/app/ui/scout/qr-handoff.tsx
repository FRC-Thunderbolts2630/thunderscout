'use client';

import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { ChevronLeftIcon, ChevronRightIcon } from '@heroicons/react/24/outline';
import { Dialog } from '@/app/ui/primitives/dialog';
import { Button } from '@/app/ui/primitives/button';
import { db } from '@/app/lib/offline/db';
import { encodeReports } from '@/app/lib/qr/payload';
import { useSession } from '@/app/lib/auth/use-session';
import type { ReportInput } from '@/app/lib/types';

/** Shows pending reports as one or more QR codes a lead scans on /admin/scan. */
export function QrHandoffDialog({ ids, onClose }: { ids: string[]; onClose: () => void }) {
    const { session } = useSession();
    const [chunks, setChunks] = useState<string[] | null>(null);
    const [svgs, setSvgs] = useState<string[]>([]);
    const [i, setI] = useState(0);
    const [auto, setAuto] = useState(true);

    useEffect(() => {
        (async () => {
            const items = await db().outbox.where('id').anyOf(ids).toArray();
            const reports: ReportInput[] = items.map(it => {
                const r = { ...it.report, source: 'qr' as const, scouter: session ? { id: session.scouterId, name: session.name } : undefined };
                if (r.kind === 'pit') return { ...r, photos: [] };
                return r;
            });
            const cs = await encodeReports(reports);
            setChunks(cs);
            setSvgs(await Promise.all(cs.map((c: string) => QRCode.toString(c, { type: 'svg', errorCorrectionLevel: 'L', margin: 1 }))));
        })();
    }, [ids, session]);

    useEffect(() => {
        if (!auto || !chunks || chunks.length < 2) return;
        const t = setInterval(() => setI(x => (x + 1) % chunks.length), 1500);
        return () => clearInterval(t);
    }, [auto, chunks]);

    return (
        <Dialog title="Hand off by QR code" description={`A scouting lead scans this on Admin → Scan QR. ${ids.length} report${ids.length === 1 ? '' : 's'}.`} onClose={onClose} size="sm"
            footer={<Button variant="primary" onClick={onClose}>Done</Button>}>
            <div className="pb-3">
                {!chunks ? <div className="skeleton aspect-square w-full rounded-xl" /> : (
                    <>
                        <div className="rounded-xl bg-white p-3 [&_svg]:w-full [&_svg]:h-auto" dangerouslySetInnerHTML={{ __html: svgs[i] ?? '' }} data-testid="qr-chunk" data-index={i} />
                        {chunks.length > 1 && (
                            <div className="mt-3 flex items-center justify-between">
                                <Button variant="ghost" size="sm" onClick={() => { setAuto(false); setI(x => (x - 1 + chunks.length) % chunks.length); }} aria-label="Previous code"><ChevronLeftIcon className="w-4 h-4" /></Button>
                                <span className="text-sm text-fg-muted tabular-nums">Code {i + 1} of {chunks.length} {auto && '· cycling'}</span>
                                <Button variant="ghost" size="sm" onClick={() => { setAuto(false); setI(x => (x + 1) % chunks.length); }} aria-label="Next code"><ChevronRightIcon className="w-4 h-4" /></Button>
                            </div>
                        )}
                        <p className="mt-2 text-xs text-fg-subtle text-center">Turn the screen brightness up. Reports are marked synced automatically once this phone is online again.</p>
                    </>
                )}
            </div>
        </Dialog>
    );
}
