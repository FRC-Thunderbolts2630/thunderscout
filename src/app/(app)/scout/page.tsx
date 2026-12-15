'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import clsx from 'clsx';
import { ArrowPathIcon, ClipboardDocumentCheckIcon, CheckIcon } from '@heroicons/react/24/outline';
import { PageHeader, PageBody } from '@/app/ui/primitives/page-header';
import { SearchInput } from '@/app/ui/primitives/search-input';
import { SegmentedControl } from '@/app/ui/primitives/segmented-control';
import { SkeletonRows } from '@/app/ui/primitives/skeleton';
import { EmptyState } from '@/app/ui/primitives/empty-state';
import { Card } from '@/app/ui/primitives/card';
import { Button } from '@/app/ui/primitives/button';
import { EventChip } from '@/app/ui/shell/event-chip';
import { NoEvent } from '@/app/ui/shell/no-event';
import { useBundle } from '@/app/lib/offline/use-bundle';
import { useSession } from '@/app/lib/auth/use-session';
import { isPlayed } from '@/app/lib/schedule';
import { STATIONS, allianceOf, matchLabel, stationLabel, stationShort, teamAtStation } from '@/app/lib/types';
import { fmtTime } from '@/app/lib/format';
import { useMyReports } from '@/app/lib/offline/use-outbox';
import { slotHref } from '@/app/lib/routes';

type Filter = 'upcoming' | 'all';

/** Pick any match and robot (unassigned scouters, re-scouting, catching up). */
export default function PickMatchPage() {
    const { bundle, loading, noEvent, refresh } = useBundle();
    const { session } = useSession();
    const [filter, setFilter] = useState<Filter>('upcoming');
    const [query, setQuery] = useState('');
    const mine = useMyReports(bundle?.event.id);
    const covered = useMemo(() => new Set(mine.map(r => `${r.matchKey}:${r.station}`)), [mine]);
    const assignedTo = useMemo(() => {
        const map = new Map<string, number>();
        for (const a of bundle?.assignments ?? []) map.set(`${a.matchKey}:${a.station}`, a.scouterId);
        return map;
    }, [bundle]);

    const matches = useMemo(() => {
        if (!bundle) return [];
        const q = query.trim();
        const n = Number(q);
        return bundle.matches.filter(m => {
            if (filter === 'upcoming' && isPlayed(m)) return false;
            if (q && Number.isFinite(n)) return m.redTeams.includes(n) || m.blueTeams.includes(n) || (m.compLevel === 'qm' && m.matchNumber === n);
            if (q) return matchLabel(m).toLowerCase().includes(q.toLowerCase());
            return true;
        });
    }, [bundle, filter, query]);

    return (
        <div className="flex flex-col h-full">
            <PageHeader title="Match scouting" back={{ href: '/', label: 'Home' }} status={<EventChip event={bundle?.event} />}
                primary={<Button variant="outline" onClick={refresh} title="Refresh schedule"><ArrowPathIcon className="w-4 h-4" /><span className="hidden sm:inline">Refresh</span></Button>} />
            <PageBody>
                <div className="max-w-4xl w-full mx-auto space-y-3">
                    {noEvent && <NoEvent />}
                    {!noEvent && (
                        <>
                            <p className="text-sm text-fg-muted">Pick a match, then tap the robot you are watching. Your assigned slots are on the Home screen.</p>
                            <div className="flex flex-wrap items-center gap-2">
                                <SegmentedControl label="Filter" value={filter} onChange={setFilter} options={[{ value: 'upcoming', label: 'Upcoming' }, { value: 'all', label: 'All' }]} />
                                <SearchInput value={query} onChange={setQuery} label="Find match or team" placeholder="Match or team…" inputMode="numeric" className="flex-1 min-w-[160px] sm:max-w-xs ml-auto" />
                            </div>
                            {loading && !bundle && <SkeletonRows rows={8} height={72} />}
                            {bundle && matches.length === 0 && <EmptyState compact icon={ClipboardDocumentCheckIcon} title="No matches to show" description="Try the All filter, or refresh the schedule." />}
                            {matches.length > 0 && (
                                <Card className="overflow-hidden divide-y divide-line/[0.06]">
                                    {matches.map(m => {
                                        const when = m.predictedTime ?? m.scheduledTime;
                                        return (
                                            <div key={m.id} data-testid="pick-match" data-match={m.key} className="px-3 sm:px-4 py-2.5 flex flex-col sm:flex-row sm:items-center gap-2">
                                                <div className="w-20 shrink-0">
                                                    <div className="font-semibold">{matchLabel(m)}</div>
                                                    <div className="text-[11px] text-fg-subtle tabular-nums">{when ? fmtTime(when, bundle?.event.timezone) : ''}</div>
                                                </div>
                                                <div className="grid grid-cols-6 gap-1.5 flex-1">
                                                    {STATIONS.map(s => {
                                                        const team = teamAtStation(m, s);
                                                        if (!team) return <span key={s} />;
                                                        const done = covered.has(`${m.key}:${s}`);
                                                        const owner = assignedTo.get(`${m.key}:${s}`);
                                                        const red = allianceOf(s) === 'red';
                                                        return (
                                                            <Link key={s} href={slotHref(m.key, s)}
                                                                aria-label={`Scout ${matchLabel(m)} ${stationLabel(s)} team ${team}`}
                                                                className={clsx('focus-ring relative flex flex-col items-center justify-center h-12 rounded-lg border transition-colors',
                                                                    red ? 'border-danger/20 bg-danger/[0.06] hover:bg-danger/15' : 'border-info/20 bg-info/[0.06] hover:bg-info/15',
                                                                    done && 'opacity-50')}>
                                                                <span className={clsx('text-[10px] font-bold', red ? 'text-danger' : 'text-info')}>{stationShort(s)}</span>
                                                                <span className="font-display font-bold tabular-nums text-sm leading-none">{team}</span>
                                                                {done && <CheckIcon className="absolute top-1 right-1 w-3 h-3 text-brand" aria-label="Already scouted by you" />}
                                                                {owner !== undefined && owner === session?.scouterId && !done && <span className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-brand" aria-label="Assigned to you" />}
                                                            </Link>
                                                        );
                                                    })}
                                                </div>
                                            </div>
                                        );
                                    })}
                                </Card>
                            )}
                        </>
                    )}
                </div>
            </PageBody>
        </div>
    );
}
