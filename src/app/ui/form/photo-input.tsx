'use client';

import { useEffect, useMemo, useState } from 'react';
import { CameraIcon, XMarkIcon } from '@heroicons/react/24/outline';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/app/lib/offline/db';

/** Resize to ≤1280px JPEG so uploads stay small on venue networks. */
async function shrink(file: File): Promise<Blob> {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, 1280 / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bmp.width * scale); canvas.height = Math.round(bmp.height * scale);
    canvas.getContext('2d')!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    return new Promise(res => canvas.toBlob(b => res(b ?? file), 'image/jpeg', 0.82));
}

/** Camera/file picker; photos are kept in IndexedDB under `reportId` until the report syncs. */
export function PhotoInput({ id, label, reportId, max = 4 }: { id: string; label: string; reportId: string; max?: number }) {
    const photosLive = useLiveQuery(() => db().photos.where('reportId').equals(reportId).toArray(), [reportId]);
    const photos = useMemo(() => photosLive ?? [], [photosLive]);
    const [urls, setUrls] = useState<Record<string, string>>({});
    useEffect(() => {
        const next: Record<string, string> = {};
        for (const p of photos) next[p.id] = URL.createObjectURL(p.blob);
        setUrls(next);
        return () => { for (const u of Object.values(next)) URL.revokeObjectURL(u); };
    }, [photos]);

    const add = async (files: FileList | null) => {
        if (!files) return;
        for (const f of Array.from(files).slice(0, max - photos.length)) {
            const blob = await shrink(f);
            await db().photos.add({ id: crypto.randomUUID(), reportId, blob, status: 'pending', createdAt: new Date().toISOString() });
        }
    };
    return (
        <div className="rounded-2xl border border-line/[0.08] bg-surface p-3 sm:p-4" data-field={id}>
            <div className="text-[11px] sm:text-xs uppercase tracking-wider font-semibold text-fg-muted">{label} <span className="text-fg-subtle">· {photos.length}/{max}</span></div>
            <div className="mt-2 grid grid-cols-4 gap-2">
                {photos.map(p => (
                    <div key={p.id} className="relative aspect-square rounded-xl overflow-hidden bg-surface-3">
                        {urls[p.id] && <img src={urls[p.id]} alt="Robot" className="w-full h-full object-cover" />}
                        <button type="button" aria-label="Remove photo" onClick={() => db().photos.delete(p.id)} className="absolute top-1 right-1 w-7 h-7 rounded-full bg-black/60 text-white flex items-center justify-center"><XMarkIcon className="w-4 h-4" /></button>
                    </div>
                ))}
                {photos.length < max && (
                    <label className="focus-within:ring-2 ring-brand/70 aspect-square rounded-xl border border-dashed border-line/20 bg-surface-3/50 flex flex-col items-center justify-center text-fg-muted cursor-pointer hover:border-brand/40">
                        <CameraIcon className="w-7 h-7" aria-hidden="true" />
                        <span className="text-[11px] mt-1">Add photo</span>
                        <input type="file" accept="image/*" capture="environment" multiple className="sr-only" aria-label={`Add ${label}`} onChange={e => { add(e.target.files); e.target.value = ''; }} />
                    </label>
                )}
            </div>
        </div>
    );
}
