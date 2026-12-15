'use client';

import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { ChevronLeftIcon, ChevronRightIcon } from '@heroicons/react/24/outline';
import { Button } from '@/app/ui/primitives/button';
import { encodeReports } from '@/app/lib/qr/payload';
import { db } from '@/app/lib/offline/db';
import type { ReportInput } from '@/app/lib/types';

/** Reports for a QR handoff, read from the phone's outbox (so they can be shown any time later, offline). */
export async function handoffReports(ids: string[], fallbackAuthor?: { id: number; name: string } | null): Promise<ReportInput[]> {
    const items = await db().outbox.where('id').anyOf(ids).toArray();
    return items.map(it => {
        // Credit the report's author (stamped at submit), not whoever is signed in now.
        const author = it.scouterId ? { id: it.scouterId, name: it.scouterName ?? 'Scout' } : fallbackAuthor ?? undefined;
        const r = { ...it.report, source: 'qr' as const, scouter: author };
        // Photos stay on the phone and upload later; they are far too big for a QR code.
        if (r.kind === 'pit') return { ...r, photos: [] };
        return r;
    });
}

/** QR strings -> SVG, cycling every 1.5 s when there are several, with manual prev/next. */
export function QrCodes({ chunks, label = 'QR code' }: { chunks: string[] | null; label?: string }) {
    const [svgs, setSvgs] = useState<string[]>([]);
    const [i, setI] = useState(0);
    const [auto, setAuto] = useState(true);

    useEffect(() => {
        let cancelled = false;
        setI(0);
        if (!chunks) { setSvgs([]); return; }
        Promise.all(chunks.map(c => QRCode.toString(c, { type: 'svg', errorCorrectionLevel: 'L', margin: 1 }))).then(s => { if (!cancelled) setSvgs(s); });
        return () => { cancelled = true; };
    }, [chunks]);

    useEffect(() => {
        if (!auto || !chunks || chunks.length < 2) return;
        const t = setInterval(() => setI(x => (x + 1) % chunks.length), 1500);
        return () => clearInterval(t);
    }, [auto, chunks]);

    if (!chunks || svgs.length !== chunks.length) return <div className="skeleton aspect-square w-full rounded-xl" aria-label="Making the QR code" />;
    const n = chunks.length;
    return (
        <div>
            {/* data-payload is the text inside the code (same data the image shows); tests read it to "scan". */}
            <div role="img" aria-label={n > 1 ? `${label} ${i + 1} of ${n}` : label} className="rounded-xl bg-white p-3 [&_svg]:w-full [&_svg]:h-auto"
                dangerouslySetInnerHTML={{ __html: svgs[i] ?? '' }} data-testid="qr-chunk" data-index={i} data-total={n} data-payload={chunks[i]} />
            {n > 1 && (
                <div className="mt-3 flex items-center justify-between">
                    <Button variant="ghost" size="sm" onClick={() => { setAuto(false); setI(x => (x - 1 + n) % n); }} aria-label="Previous code"><ChevronLeftIcon className="w-4 h-4" /></Button>
                    <span className="text-sm text-fg-muted tabular-nums">Code {i + 1} of {n} {auto && '· cycling'}</span>
                    <Button variant="ghost" size="sm" onClick={() => { setAuto(false); setI(x => (x + 1) % n); }} aria-label="Next code"><ChevronRightIcon className="w-4 h-4" /></Button>
                </div>
            )}
        </div>
    );
}

/** Encode the given outbox rows into QR chunks (null while working). */
export function useHandoffChunks(ids: string[], fallbackAuthor?: { id: number; name: string } | null): string[] | null {
    const [chunks, setChunks] = useState<string[] | null>(null);
    const key = ids.join(',');
    useEffect(() => {
        let cancelled = false;
        setChunks(null);
        if (!key) return;
        (async () => {
            const reports = await handoffReports(key.split(','), fallbackAuthor);
            const cs = reports.length ? await encodeReports(reports) : [];
            if (!cancelled) setChunks(cs);
        })();
        return () => { cancelled = true; };
    }, [key, fallbackAuthor?.id, fallbackAuthor?.name]); // eslint-disable-line react-hooks/exhaustive-deps
    return chunks;
}
