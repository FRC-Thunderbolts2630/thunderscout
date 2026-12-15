'use client';

import { useRef, useState } from 'react';
import { CheckCircleIcon, QrCodeIcon } from '@heroicons/react/24/outline';
import { Dialog } from '@/app/ui/primitives/dialog';
import { Button } from '@/app/ui/primitives/button';
import { useToast } from '@/app/ui/primitives/toast';
import { useSession } from '@/app/lib/auth/use-session';
import { markHandoffConfirmed, markHandoffShown } from '@/app/lib/offline/outbox';
import { parseAck } from '@/app/lib/qr/payload';
import { QrCodes, useHandoffChunks } from './qr-codes';
import { QrScanner } from './qr-scanner';

/** Apply a lead's confirmation text to this phone's outbox. Returns how many of `ids` it covered, or null if it is not a confirmation. */
export async function applyAck(text: string): Promise<number | null> {
    const acked = parseAck(text);
    if (!acked) return null;
    return markHandoffConfirmed(acked);
}

/**
 * Shows pending reports as one or more QR codes a lead scans on Admin → Scan QR, then lets the scouter
 * scan the lead's confirmation code so the reports show "Lead has it", all with no signal on either phone.
 */
export function QrHandoffDialog({ ids, onClose, startConfirming = false }: { ids: string[]; onClose: () => void; startConfirming?: boolean }) {
    const { session } = useSession();
    const toast = useToast();
    const chunks = useHandoffChunks(ids, session ? { id: session.scouterId, name: session.name } : null);
    const [confirming, setConfirming] = useState(startConfirming);
    const [hint, setHint] = useState<string | null>(null);

    const close = () => { void markHandoffShown(ids); onClose(); };

    const seen = useRef(new Set<string>());
    const onAck = async (text: string) => {
        // The camera reports the same code on every frame: handle each text once.
        if (seen.current.has(text)) return;
        seen.current.add(text);
        const n = await applyAck(text);
        if (n === null) { setHint('That is not a lead confirmation code. Ask the lead to show "Confirmation for the scouter".'); return; }
        if (n === 0) { setHint('That confirmation is for other reports.'); return; }
        toast({ type: 'success', message: `Lead has ${n} report${n === 1 ? '' : 's'}. They still upload from this phone when it has signal.` });
        onClose();
    };

    return (
        <Dialog title="Hand off by QR code" description={`A scouting lead scans this on Manage → Scan QR. ${ids.length} report${ids.length === 1 ? '' : 's'}.`} onClose={close} size="sm"
            footer={<Button variant="primary" onClick={close}>Done</Button>}>
            <div className="pb-3 space-y-3">
                {!confirming ? (
                    <>
                        <QrCodes chunks={chunks} label="Report QR code" />
                        <p className="text-xs text-fg-subtle text-center">Turn the screen brightness up. No need to screenshot: you can show this again any time from Uploads.</p>
                        <Button variant="outline" className="w-full" onClick={() => { setHint(null); setConfirming(true); }}>
                            <CheckCircleIcon className="w-5 h-5" /> Scan lead&apos;s confirmation
                        </Button>
                    </>
                ) : (
                    <>
                        <QrScanner onText={onAck} prompt="Point the camera at the confirmation code on the lead's phone." pasteLabel="Confirmation text" pastePlaceholder="TSACK|…" />
                        {hint && <p role="alert" className="text-sm text-warn">{hint}</p>}
                        <Button variant="ghost" className="w-full" onClick={() => setConfirming(false)}><QrCodeIcon className="w-5 h-5" /> Show my QR code again</Button>
                    </>
                )}
            </div>
        </Dialog>
    );
}
