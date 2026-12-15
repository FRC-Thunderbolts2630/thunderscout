'use client';

import { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { MatchForm } from '@/app/ui/scout/match-form';
import { STATIONS, type Station } from '@/app/lib/types';
import { EmptyState } from '@/app/ui/primitives/empty-state';
import { ClipboardDocumentCheckIcon } from '@heroicons/react/24/outline';

/**
 * Static shell for one match slot (`?m=<matchKey>&s=<station>`). It has no dynamic segment, so the
 * service worker caches a single copy that opens every slot offline.
 */
export default function SlotPage() {
    return <Suspense fallback={null}><SlotRoute /></Suspense>;
}

type Slot = { matchKey: string; station: Station };

function SlotRoute() {
    const params = useSearchParams();
    const m = params.get('m') ?? '';
    const s = params.get('s') ?? '';
    const fromUrl: Slot | null = m && STATIONS.includes(s as Station) ? { matchKey: m, station: s as Station } : null;
    // After Submit the form rewrites the URL to /scout/submitted?report=… (so it deep-links) without
    // leaving this page; Next then hands us the new query. Keep the last real slot so the Saved screen stays.
    const [slot, setSlot] = useState<Slot | null>(fromUrl);
    if (fromUrl && (fromUrl.matchKey !== slot?.matchKey || fromUrl.station !== slot?.station)) setSlot(fromUrl);
    const current = fromUrl ?? slot;
    if (!current) {
        return <div className="p-6"><EmptyState icon={ClipboardDocumentCheckIcon} title="Pick a match first" description="Open a match from Home or Match scouting." /></div>;
    }
    return <MatchForm key={`${current.matchKey}:${current.station}`} matchKey={current.matchKey} station={current.station} />;
}
