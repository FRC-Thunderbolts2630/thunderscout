'use client';

import { useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import { QrCodeIcon } from '@heroicons/react/24/outline';
import { Card } from '@/app/ui/primitives/card';
import { Button } from '@/app/ui/primitives/button';
import { TextInput } from '@/app/ui/primitives/field';

type Detector = { detect: (src: ImageBitmapSource) => Promise<{ rawValue: string }[]> };

/**
 * Camera loop that reports every QR text it sees (BarcodeDetector where the browser has it, jsQR
 * otherwise). Works with no signal: everything runs on the phone.
 */
export function useQrScanner(active: boolean, onText: (text: string) => void) {
    const videoRef = useRef<HTMLVideoElement>(null);
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const [error, setError] = useState<string | null>(null);
    const handler = useRef(onText);
    handler.current = onText;

    useEffect(() => {
        if (!active) return;
        setError(null);
        let stream: MediaStream | null = null;
        let raf = 0;
        let stopped = false;
        let detector: Detector | null = null;
        const BD = (window as unknown as { BarcodeDetector?: new (o: { formats: string[] }) => Detector }).BarcodeDetector;
        if (BD) try { detector = new BD({ formats: ['qr_code'] }); } catch { detector = null; }
        (async () => {
            try {
                stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
                if (stopped) { stream.getTracks().forEach(t => t.stop()); return; }
                const v = videoRef.current!; v.srcObject = stream; await v.play();
                const tick = async () => {
                    if (stopped) return;
                    if (!videoRef.current || v.readyState < 2) { raf = requestAnimationFrame(tick); return; }
                    if (detector) {
                        try { const codes = await detector.detect(v); for (const c of codes) handler.current(c.rawValue); } catch { /* ignore */ }
                    } else {
                        const c = canvasRef.current!; c.width = v.videoWidth; c.height = v.videoHeight;
                        const ctx = c.getContext('2d', { willReadFrequently: true })!; ctx.drawImage(v, 0, 0);
                        const img = ctx.getImageData(0, 0, c.width, c.height);
                        const code = jsQR(img.data, img.width, img.height, { inversionAttempts: 'dontInvert' });
                        if (code?.data) handler.current(code.data);
                    }
                    raf = requestAnimationFrame(tick);
                };
                raf = requestAnimationFrame(tick);
            } catch {
                setError('Camera not available. You can paste the code text below instead.');
            }
        })();
        return () => { stopped = true; cancelAnimationFrame(raf); stream?.getTracks().forEach(t => t.stop()); };
    }, [active]);

    return { videoRef, canvasRef, error };
}

/** Camera box with start/stop, an overlay slot (progress) and a paste fallback. */
export function QrScanner({ onText, prompt, overlay, pasteLabel = 'Code text', pastePlaceholder }: {
    onText: (text: string) => void;
    prompt: string;
    overlay?: React.ReactNode;
    pasteLabel?: string;
    pastePlaceholder?: string;
}) {
    const [active, setActive] = useState(false);
    const [manual, setManual] = useState('');
    const { videoRef, canvasRef, error } = useQrScanner(active, onText);
    useEffect(() => { if (error) setActive(false); }, [error]);

    return (
        <div className="space-y-3">
            <Card className="overflow-hidden">
                <div className="relative aspect-[4/3] bg-black">
                    <video ref={videoRef} className="w-full h-full object-cover" muted playsInline />
                    <canvas ref={canvasRef} className="hidden" />
                    {!active && (
                        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-center p-4">
                            <QrCodeIcon className="w-10 h-10 text-fg-muted" aria-hidden="true" />
                            <p className="text-sm text-fg-muted">{prompt}</p>
                            <Button variant="primary" onClick={() => setActive(true)}>Start camera</Button>
                        </div>
                    )}
                    {active && overlay && <div className="absolute bottom-2 left-2">{overlay}</div>}
                </div>
                {active && <div className="p-2"><Button variant="ghost" className="w-full" onClick={() => setActive(false)}>Stop camera</Button></div>}
            </Card>
            {error && <p role="alert" className="text-sm text-danger">{error}</p>}
            <details className="text-sm">
                <summary className="cursor-pointer text-fg-muted focus-ring rounded">Paste code text instead</summary>
                <form className="mt-2 flex gap-2" onSubmit={e => { e.preventDefault(); if (manual.trim()) onText(manual.trim()); setManual(''); }}>
                    <TextInput aria-label={pasteLabel} value={manual} onChange={e => setManual(e.target.value)} className="flex-1 font-mono" placeholder={pastePlaceholder} />
                    <Button type="submit">Add</Button>
                </form>
            </details>
        </div>
    );
}
