'use client';

import { useMemo, useState } from 'react';
import { ArrowPathIcon, CalendarDaysIcon } from '@heroicons/react/24/outline';
import { PageHeader, PageBody } from '@/app/ui/primitives/page-header';
import { SegmentedControl } from '@/app/ui/primitives/segmented-control';
import { SearchInput } from '@/app/ui/primitives/search-input';
import { SkeletonRows } from '@/app/ui/primitives/skeleton';
import { EmptyState } from '@/app/ui/primitives/empty-state';
import { Card } from '@/app/ui/primitives/card';
import { Button } from '@/app/ui/primitives/button';
import { EventChip } from '@/app/ui/shell/event-chip';
import { NoEvent } from '@/app/ui/shell/no-event';
import { MatchListRow } from '@/app/ui/scout/match-list-row';
import { useBundle } from '@/app/lib/offline/use-bundle';
import { useSession } from '@/app/lib/auth/use-session';
import { isPlayed } from '@/app/lib/schedule';
import { matchLabel } from '@/app/lib/types';

type Filter = 'all' | 'ours' | 'upcoming' | 'playoffs';

export default function MatchesPage() {
    const { bundle, loading, noEvent, refresh, fromCache } = useBundle();
    const { session } = useSession();
    const ourTeam = bundle?.ourTeam ?? session?.ourTeam ?? 2630;
    const [filter, setFilter] = useState<Filter>('ours');
    const [query, setQuery] = useState('');

    const matches = useMemo(() => {
        if (!bundle) return [];
        const q = query.trim();
        return bundle.matches.filter(m => {
            if (filter === 'ours' && !(m.redTeams.includes(ourTeam) || m.blueTeams.includes(ourTeam))) return false;
            if (filter === 'upcoming' && isPlayed(m)) return false;
            if (filter === 'playoffs' && m.compLevel === 'qm') return false;
            if (q) {
                const n = Number(q);
                if (Number.isFinite(n) && q !== '') {
                    const inTeams = m.redTeams.includes(n) || m.blueTeams.includes(n) || (m.compLevel === 'qm' && m.matchNumber === n);
                    if (!inTeams) return false;
                } else if (!matchLabel(m).toLowerCase().includes(q.toLowerCase())) return false;
            }
            return true;
        });
    }, [bundle, filter, query, ourTeam]);

    const counts = useMemo(() => bundle ? {
        all: bundle.matches.length,
        ours: bundle.matches.filter(m => m.redTeams.includes(ourTeam) || m.blueTeams.includes(ourTeam)).length,
        upcoming: bundle.matches.filter(m => !isPlayed(m)).length,
        playoffs: bundle.matches.filter(m => m.compLevel !== 'qm').length,
    } : undefined, [bundle, ourTeam]);

    return (
        <div className="flex flex-col h-full">
            <PageHeader title="Matches" back={{ href: '/', label: 'Home' }} status={<EventChip event={bundle?.event} />}
                primary={<Button variant="outline" size="md" onClick={refresh} title="Refresh schedule"><ArrowPathIcon className="w-4 h-4" /><span className="hidden sm:inline">Refresh</span></Button>}
            />
            <PageBody>
                <div className="max-w-5xl w-full mx-auto space-y-3">
                    {noEvent && <NoEvent />}
                    {!noEvent && (
                        <>
                            <div className="flex flex-wrap items-center gap-2">
                                <SegmentedControl label="Filter matches" value={filter} onChange={setFilter} options={[
                                    { value: 'ours', label: `Our matches`, count: counts?.ours },
                                    { value: 'upcoming', label: 'Upcoming', count: counts?.upcoming },
                                    { value: 'all', label: 'All', count: counts?.all },
                                    { value: 'playoffs', label: 'Playoffs', count: counts?.playoffs },
                                ]} />
                                <SearchInput value={query} onChange={setQuery} label="Find match or team" placeholder="Match or team…" inputMode="numeric" className="flex-1 min-w-[160px] sm:max-w-xs ml-auto" />
                            </div>
                            {loading && !bundle && <SkeletonRows rows={10} height={56} />}
                            {bundle && bundle.matches.length === 0 && (
                                <EmptyState compact icon={CalendarDaysIcon} title="No schedule yet" description="The match schedule appears after the event is synced from The Blue Alliance (or pasted for a manual event)." />
                            )}
                            {bundle && bundle.matches.length > 0 && matches.length === 0 && (
                                <EmptyState compact icon={CalendarDaysIcon} title="No matches match that filter" />
                            )}
                            {matches.length > 0 && (
                                <Card className="overflow-hidden">
                                    {matches.map(m => <MatchListRow key={m.id} match={m} ourTeam={ourTeam} timezone={bundle?.event.timezone} href={`/matches/${m.key}`} />)}
                                </Card>
                            )}
                            {fromCache && <p className="text-xs text-fg-subtle">Showing the schedule saved on this device.</p>}
                        </>
                    )}
                </div>
            </PageBody>
        </div>
    );
}
