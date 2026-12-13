'use client';

import { useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import { QrCodeIcon, CheckCircleIcon } from '@heroicons/react/24/outline';
import { PageHeader, PageBody } from '@/app/ui/primitives/page-header';
import { Card, CardLabel } from '@/app/ui/primitives/card';
import { Button } from '@/app/ui/primitives/button';
import { Pill } from '@/app/ui/primitives/pill';
import { useToast } from '@/app/ui/primitives/toast';
import { ChunkCollector, parseChunk } from '@/app/lib/qr/payload';
import { api } from '@/app/lib/client-api';
import type { ReportInput } from '@/app/lib/types';

type Result = { id: string; status: 'ok' | 'duplicate' | 'rejected'; reason?: string };

/** Lead's phone: scan QR codes from offline scouters and post the reports. */
export function ScanAdmin() {
    const toast = useToast();
    const videoRef = useRef<HTMLVideoElement>(null);
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const collector = useRef(new ChunkCollector());
    const seen = useRef(new Set<string>());
    const [active, setActive] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [progress, setProgress] = useState<{ have: number; total: number } | null>(null);
    const [received, setReceived] = useState<ReportInput[]>([]);
    const [results, setResults] = useState<Result[]>([]);
    const [sending, setSending] = useState(false);
    const [manual, setManual] = useState('');

    const handleText = async (text: string) => {
        if (seen.current.has(text)) return;
        const chunk = parseChunk(text);
        if (!chunk) return;
        seen.current.add(text);
        const p = collector.current.add(chunk);
        setProgress({ have: p.have, total: p.total });
        if (collector.current.isComplete(chunk.setId, chunk.total)) {
            try {
                const reports = await collector.current.decode(chunk.setId, chunk.total);
                setReceived(prev => { const ids = new Set(prev.map(r => r.id)); return [...prev, ...reports.filter(r => !ids.has(r.id))]; });
                setProgress(null);
                try { navigator.vibrate?.(30); } catch { /* ignore */ }
            } catch { setError('Could not decode the code set; ask for it again.'); }
        }
    };

    useEffect(() => {
        if (!active) return;
        let stream: MediaStream | null = null;
        let raf = 0;
        let detector: { detect: (src: ImageBitmapSource) => Promise<{ rawValue: string }[]> } | null = null;
        const BD = (window as unknown as { BarcodeDetector?: new (o: { formats: string[] }) => typeof detector }).BarcodeDetector;
        if (BD) try { detector = new BD({ formats: ['qr_code'] }); } catch { detector = null; }
        (async () => {
            try {
                stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
                const v = videoRef.current!; v.srcObject = stream; await v.play();
                const tick = async () => {
                    if (!videoRef.current || v.readyState < 2) { raf = requestAnimationFrame(tick); return; }
                    if (detector) {
                        try { const codes = await detector.detect(v); for (const c of codes) handleText(c.rawValue); } catch { /* ignore */ }
                    } else {
                        const c = canvasRef.current!; c.width = v.videoWidth; c.height = v.videoHeight;
                        const ctx = c.getContext('2d', { willReadFrequently: true })!; ctx.drawImage(v, 0, 0);
                        const img = ctx.getImageData(0, 0, c.width, c.height);
                        const code = jsQR(img.data, img.width, img.height, { inversionAttempts: 'dontInvert' });
                        if (code?.data) handleText(code.data);
                    }
                    raf = requestAnimationFrame(tick);
                };
                raf = requestAnimationFrame(tick);
            } catch (e) { setError('Camera not available. You can paste the code text below instead.'); setActive(false); }
        })();
        return () => { cancelAnimationFrame(raf); stream?.getTracks().forEach(t => t.stop()); };
    }, [active]);

    const send = async () => {
        setSending(true);
        try {
            const out: Result[] = [];
            for (let i = 0; i < received.length; i += 25) {
                const { results } = await api<{ results: Result[] }>('/api/reports/batch', { body: { reports: received.slice(i, i + 25).map(r => ({ ...r, source: 'qr' })) } });
                out.push(...results);
            }
            setResults(out);
            const ok = out.filter(r => r.status !== 'rejected').length;
            toast({ type: ok === out.length ? 'success' : 'error', message: `${ok} of ${out.length} reports stored.` });
            setReceived([]);
        } catch (e) { toast({ type: 'error', message: (e as Error).message }); }
        finally { setSending(false); }
    };

    return (
        <div className="flex flex-col h-full">
            <PageHeader title="Scan QR handoff" back={{ href: '/admin', label: 'Manage' }} />
            <PageBody>
                <div className="max-w-xl w-full mx-auto space-y-3">
                    <Card className="overflow-hidden">
                        <div className="relative aspect-[4/3] bg-black">
                            <video ref={videoRef} className="w-full h-full object-cover" muted playsInline />
                            <canvas ref={canvasRef} className="hidden" />
                            {!active && <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-center p-4"><QrCodeIcon className="w-10 h-10 text-fg-muted" /><p className="text-sm text-fg-muted">Point the camera at the scouter&apos;s screen. Multi-code sets are collected automatically.</p><Button variant="primary" onClick={() => { setError(null); setActive(true); }}>Start camera</Button></div>}
                            {active && progress && <div className="absolute bottom-2 left-2"><Pill tone="info">Code {progress.have} of {progress.total}</Pill></div>}
                        </div>
                        {active && <div className="p-2"><Button variant="ghost" className="w-full" onClick={() => setActive(false)}>Stop camera</Button></div>}
                    </Card>
                    {error && <p role="alert" className="text-sm text-danger">{error}</p>}
                    <details className="text-sm"><summary className="cursor-pointer text-fg-muted">Paste code text instead</summary>
                        <div className="mt-2 flex gap-2"><input aria-label="Code text" value={manual} onChange={e => setManual(e.target.value)} className="flex-1 h-10 rounded-xl bg-surface border border-line/12 px-3 text-sm font-mono" placeholder="TS|abc123|1/1|…" /><Button onClick={() => { handleText(manual); setManual(''); }}>Add</Button></div>
                    </details>
                    <Card className="p-4 space-y-2">
                        <div className="flex items-center justify-between"><CardLabel>Received</CardLabel><Pill tone={received.length ? 'brand' : 'muted'}>{received.length} report{received.length === 1 ? '' : 's'}</Pill></div>
                        {received.length > 0 && <ul className="text-sm divide-y divide-line/[0.06]">{received.map(r => <li key={r.id} className="py-1.5 flex items-center justify-between"><span>{r.kind === 'match' ? `${r.matchKey.split('_').pop()?.toUpperCase()} · ${r.station} · ${r.teamNumber}` : `Pit · ${r.teamNumber}`}</span><span className="text-xs text-fg-muted">{r.scouter?.name ?? 'unknown scouter'}</span></li>)}</ul>}
                        <Button variant="primary" className="w-full" disabled={received.length === 0} loading={sending} onClick={send}><CheckCircleIcon className="w-5 h-5" /> Send to the team</Button>
                        {results.length > 0 && <ul className="text-xs text-fg-muted">{results.map(r => <li key={r.id}>{r.id.slice(0, 8)} · {r.status}{r.reason ? ` · ${r.reason}` : ''}</li>)}</ul>}
                    </Card>
                </div>
            </PageBody>
        </div>
    );
}
