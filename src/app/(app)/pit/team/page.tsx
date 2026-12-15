'use client';

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { WrenchScrewdriverIcon } from '@heroicons/react/24/outline';
import { PitForm } from '@/app/ui/pit/pit-form';
import { EmptyState } from '@/app/ui/primitives/empty-state';

/** Static shell for one team's pit form (`?t=<team>`), cached once by the service worker for offline use. */
export default function PitTeamPage() {
    return <Suspense fallback={null}><PitTeamRoute /></Suspense>;
}

function PitTeamRoute() {
    const team = Number(useSearchParams().get('t'));
    if (!Number.isInteger(team) || team <= 0) {
        return <div className="p-6"><EmptyState icon={WrenchScrewdriverIcon} title="Pick a team first" description="Open a team from Pit scouting." /></div>;
    }
    return <PitForm key={team} team={team} />;
}
