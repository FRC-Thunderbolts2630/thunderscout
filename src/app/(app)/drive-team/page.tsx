'use client';

import { useMemo } from 'react';
import Link from 'next/link';
import { TruckIcon, ArrowPathIcon } from '@heroicons/react/24/outline';
import { PageHeader, PageBody } from '@/app/ui/primitives/page-header';
import { Button } from '@/app/ui/primitives/button';
import { CardLabel } from '@/app/ui/primitives/card';
import { EmptyState } from '@/app/ui/primitives/empty-state';
import { EventChip } from '@/app/ui/shell/event-chip';
import { NoEvent } from '@/app/ui/shell/no-event';
import { MatchPreview } from '@/app/ui/analytics/match-preview';
import { MatchListRow } from '@/app/ui/scout/match-list-row';
import { useBundle } from '@/app/lib/offline/use-bundle';
import { useSession } from '@/app/lib/auth/use-session';
import { matchesOfTeam, nextMatchOfTeam } from '@/app/lib/schedule';
import { matchLabel } from '@/app/lib/types';
import { fmtTime, fmtUntil } from '@/app/lib/format';

/** Our next match at a glance: partners, opponents, prediction, RP odds. */
export default function DriveTeamPage() {
    const { bundle, loading, noEvent, refresh } = useBundle();
    const { session } = useSession();
    const ourTeam = bundle?.ourTeam ?? session?.ourTeam ?? 2630;
    const next = useMemo(() => (bundle ? nextMatchOfTeam(bundle.matches, ourTeam) : undefined), [bundle, ourTeam]);
    const ours = useMemo(() => (bundle ? matchesOfTeam(bundle.matches, ourTeam) : []), [bundle, ourTeam]);
    const when = next?.predictedTime ?? next?.scheduledTime;
    return (
        <div className="flex flex-col h-full">
            <PageHeader title={next ? `Next: ${matchLabel(next)}${when ? ` · ${fmtTime(when, bundle?.event.timezone)} · ${fmtUntil(when)}` : ''}` : 'Drive team'} back={{ href: '/', label: 'Home' }} status={<EventChip event={bundle?.event} />}
                primary={<Button variant="outline" onClick={refresh}><ArrowPathIcon className="w-4 h-4" /><span className="hidden sm:inline">Refresh</span></Button>} />
            <PageBody>
                <div className="max-w-6xl w-full mx-auto space-y-4">
                    {noEvent && <NoEvent />}
                    {bundle && !next && !loading && <EmptyState icon={TruckIcon} title={`No upcoming match for ${ourTeam}`} description="All our matches are played, or the schedule is not loaded yet." />}
                    {next && <MatchPreview key={next.key} matchKey={next.key} embedded />}
                    {bundle && ours.length > 0 && (
                        <section className="space-y-2">
                            <CardLabel>Our schedule</CardLabel>
                            <div className="rounded-2xl border border-line/[0.08] bg-surface overflow-hidden">
                                {ours.map(m => <MatchListRow key={m.id} match={m} ourTeam={ourTeam} timezone={bundle.event.timezone} href={`/matches/${m.key}`} />)}
                            </div>
                            <p className="text-xs text-fg-subtle">Tap a match for its preview. <Link href="/matches" className="underline">All matches</Link></p>
                        </section>
                    )}
                </div>
            </PageBody>
        </div>
    );
}
