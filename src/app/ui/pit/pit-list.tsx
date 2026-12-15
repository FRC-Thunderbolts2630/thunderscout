'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import clsx from 'clsx';
import { WrenchScrewdriverIcon, ArrowPathIcon, CheckIcon } from '@heroicons/react/24/outline';
import { PageHeader, PageBody } from '@/app/ui/primitives/page-header';
import { SearchInput } from '@/app/ui/primitives/search-input';
import { SegmentedControl } from '@/app/ui/primitives/segmented-control';
import { SkeletonCards } from '@/app/ui/primitives/skeleton';
import { EmptyState } from '@/app/ui/primitives/empty-state';
import { Button } from '@/app/ui/primitives/button';
import { Tag } from '@/app/ui/primitives/pill';
import { EventChip } from '@/app/ui/shell/event-chip';
import { NoEvent } from '@/app/ui/shell/no-event';
import { useBundle } from '@/app/lib/offline/use-bundle';
import { useDraftIds, pitDraftId } from '@/app/lib/offline/use-outbox';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/app/lib/offline/db';
import { pitHref } from '@/app/lib/routes';

type Filter = 'all' | 'todo' | 'done';

export function PitList() {
    const { bundle, loading, noEvent, refresh } = useBundle();
    const drafts = useDraftIds();
    const [filter, setFilter] = useState<Filter>('all');
    const [query, setQuery] = useState('');
    const mine = useLiveQuery(async () => bundle ? db().outbox.where('eventId').equals(bundle.event.id).and(r => r.kind === 'pit').toArray() : [], [bundle?.event.id]);
    const doneLocal = useMemo(() => new Set((mine ?? []).map(r => r.report.teamNumber)), [mine]);
    const done = useMemo(() => new Set([...(bundle?.pitDone ?? []), ...doneLocal]), [bundle, doneLocal]);
    const ourTeam = bundle?.ourTeam ?? 2630;

    const teams = useMemo(() => (bundle?.teams ?? []).filter(t => {
        const isDone = done.has(t.number);
        if (filter === 'todo' && isDone) return false;
        if (filter === 'done' && !isDone) return false;
        const q = query.trim().toLowerCase();
        return !q || String(t.number).includes(q) || (t.nickname ?? '').toLowerCase().includes(q);
    }), [bundle, done, filter, query]);

    const total = bundle?.teams.length ?? 0;
    return (
        <div className="flex flex-col h-full">
            <PageHeader title="Pit scouting" back={{ href: '/', label: 'Home' }} status={<EventChip event={bundle?.event} />}
                primary={<Button variant="outline" onClick={refresh} title="Refresh"><ArrowPathIcon className="w-4 h-4" /><span className="hidden sm:inline">Refresh</span></Button>} />
            <PageBody>
                <div className="max-w-5xl w-full mx-auto space-y-3">
                    {noEvent && <NoEvent />}
                    {!noEvent && (
                        <>
                            <div className="flex flex-wrap items-center gap-2">
                                <SegmentedControl label="Filter pits" value={filter} onChange={setFilter} options={[
                                    { value: 'all', label: 'All', count: total }, { value: 'todo', label: 'Not started', count: total - done.size }, { value: 'done', label: 'Done', count: done.size },
                                ]} />
                                <SearchInput value={query} onChange={setQuery} label="Find team" placeholder="Team…" inputMode="numeric" className="flex-1 min-w-[160px] sm:max-w-xs ml-auto" />
                            </div>
                            {total > 0 && (
                                <div className="flex items-center gap-3 text-sm text-fg-muted">
                                    <div className="flex-1 h-1.5 rounded-full bg-surface-3 overflow-hidden"><div className="h-full bg-info rounded-full transition-[width]" style={{ width: `${(done.size / total) * 100}%` }} /></div>
                                    <span className="tabular-nums"><strong className="text-fg">{done.size}</strong> of {total} pits done</span>
                                </div>
                            )}
                            {loading && !bundle && <SkeletonCards count={8} className="grid-cols-2 sm:grid-cols-3 lg:grid-cols-4" />}
                            {bundle && total === 0 && <EmptyState compact icon={WrenchScrewdriverIcon} title="No teams yet" description="Teams appear once the event's team list is synced or a schedule is pasted." />}
                            {teams.length > 0 && (
                                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
                                    {teams.map((t, i) => {
                                        const isDone = done.has(t.number);
                                        const hasDraft = bundle && drafts.has(pitDraftId(bundle.event.id, t.number));
                                        return (
                                            <Link key={t.number} href={pitHref(t.number)} data-testid="pit-card" data-team={t.number} data-status={isDone ? 'done' : hasDraft ? 'draft' : 'todo'}
                                                aria-label={`Pit scout team ${t.number}`}
                                                style={{ animationDelay: `${Math.min(i, 12) * 25}ms` }}
                                                className={clsx('focus-ring animate-fade-up relative rounded-2xl border bg-surface p-3.5 hover:border-brand/40 hover:bg-surface-2 transition-colors',
                                                    isDone ? 'border-brand/30' : 'border-line/[0.08]', t.number === ourTeam && 'ring-1 ring-brand/60')}>
                                                <div className="flex items-start justify-between gap-2">
                                                    <span className="font-display text-2xl font-extrabold tabular-nums tracking-tight">{t.number}</span>
                                                    {isDone ? <Tag tone="brand"><CheckIcon className="w-3 h-3 mr-0.5" />Done</Tag> : hasDraft ? <Tag tone="warn">Draft</Tag> : null}
                                                </div>
                                                <div className="mt-1 text-xs text-fg-muted truncate">{t.nickname ?? t.name ?? '—'}</div>
                                            </Link>
                                        );
                                    })}
                                </div>
                            )}
                        </>
                    )}
                </div>
            </PageBody>
        </div>
    );
}
