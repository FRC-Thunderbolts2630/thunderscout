'use client';

import Link from 'next/link';
import { useMemo } from 'react';
import { ClipboardDocumentCheckIcon, WrenchScrewdriverIcon, CloudArrowUpIcon, UsersIcon, CalendarDaysIcon, ShieldCheckIcon, ArrowPathIcon, TruckIcon } from '@heroicons/react/24/outline';
import { PageHeader, PageBody } from '@/app/ui/primitives/page-header';
import { Card, CardLabel, TileLink } from '@/app/ui/primitives/card';
import { Button } from '@/app/ui/primitives/button';
import { Tag } from '@/app/ui/primitives/pill';
import { SkeletonCards } from '@/app/ui/primitives/skeleton';
import { EventChip } from '@/app/ui/shell/event-chip';
import { NoEvent } from '@/app/ui/shell/no-event';
import { ShiftCard } from '@/app/ui/scout/shift-card';
import { ShiftTimeline } from '@/app/ui/scout/shift-timeline';
import { ProgressCard, ProgressStrip } from '@/app/ui/game/progress-card';
import { shiftPlan } from '@/app/lib/shift-plan';
import { useScouterStats } from '@/app/lib/hooks/use-scouter-stats';
import { useSession } from '@/app/lib/auth/use-session';
import { useBundle } from '@/app/lib/offline/use-bundle';
import { currentMatch, isPlayed } from '@/app/lib/schedule';
import { matchLabel } from '@/app/lib/types';
import { useDraftIds, usePendingCount, matchDraftId } from '@/app/lib/offline/use-outbox';
import { fmtRelative } from '@/app/lib/format';

export default function HomePage() {
    const { session } = useSession();
    const { bundle, loading, noEvent, refresh, fromCache } = useBundle();
    const isAdmin = session?.role === 'admin';
    const drafts = useDraftIds();
    const pending = usePendingCount();

    const plan = useMemo(() => (bundle && session ? shiftPlan(bundle, session.scouterId) : null), [bundle, session]);
    const { data: stats } = useScouterStats();
    const draftFor = (k: string, st: string) => (bundle ? drafts.has(matchDraftId(bundle.event.id, k, st)) : false);
    const playedCount = bundle ? bundle.matches.filter(isPlayed).length : 0;
    const now = bundle ? currentMatch(bundle.matches) : undefined;
    const pitDone = bundle?.pitDone.length ?? 0;
    const pitTotal = bundle?.teams.length ?? 0;

    return (
        <div className="flex flex-col h-full">
            <PageHeader title={`Hi ${session?.name?.split(' ')[0] ?? 'there'}`} status={<EventChip event={bundle?.event} />}
                primary={bundle ? <Button variant="ghost" size="md" onClick={refresh} title="Refresh schedule"><ArrowPathIcon className="w-4 h-4" /></Button> : undefined} />
            <PageBody>
                <div className="max-w-5xl w-full mx-auto grid lg:grid-cols-[1fr_320px] gap-4">
                    <div className="space-y-4 min-w-0">
                        {noEvent && <NoEvent />}
                        {loading && !bundle && !noEvent && <SkeletonCards count={2} className="grid-cols-1" />}
                        {bundle && plan && (
                            <>
                                <ShiftCard plan={plan} timezone={bundle.event.timezone} hasDraft={draftFor} />
                                <div className="lg:hidden"><ProgressStrip data={stats} /></div>
                                {now && <p className="text-xs text-fg-subtle px-1">Field is on {matchLabel(now)}.</p>}
                                {plan.segments.length > 1 && (
                                    <Card className="p-2" as="section">
                                        <CardLabel className="px-3 pt-2 pb-1">Your shift · {plan.upcoming} match{plan.upcoming === 1 ? '' : 'es'} to go</CardLabel>
                                        <ShiftTimeline segments={plan.segments} timezone={bundle.event.timezone} hasDraft={draftFor} />
                                    </Card>
                                )}
                                {plan.status.kind !== 'none' && plan.status.kind !== 'done' && <Link href="/scout" className="inline-block"><Button variant="outline">Pick any match</Button></Link>}
                            </>
                        )}
                    </div>
                    <aside className="space-y-3">
                        {bundle && <div className="hidden lg:block"><ProgressCard data={stats} /></div>}
                        {bundle && (
                            <Link href="/pit" className="focus-ring block rounded-2xl border border-line/[0.08] bg-surface p-4 hover:border-brand/40 hover:bg-surface-2 transition-colors">
                                <div className="flex items-center justify-between">
                                    <CardLabel>Pit scouting</CardLabel>
                                    <WrenchScrewdriverIcon className="w-5 h-5 text-info" aria-hidden="true" />
                                </div>
                                <div className="mt-1 font-display text-2xl font-extrabold tabular-nums">{pitDone}<span className="text-fg-subtle text-base font-semibold"> / {pitTotal}</span></div>
                                <div className="mt-2 h-1.5 rounded-full bg-surface-3 overflow-hidden"><div className="h-full bg-info rounded-full" style={{ width: `${pitTotal ? (pitDone / pitTotal) * 100 : 0}%` }} /></div>
                            </Link>
                        )}
                        {pending > 0 && (
                            <Link href="/uploads" className="focus-ring block rounded-2xl border border-warn/30 bg-warn/[0.07] p-4 hover:bg-warn/[0.12] transition-colors">
                                <div className="flex items-center justify-between"><CardLabel className="text-warn">Pending uploads</CardLabel><CloudArrowUpIcon className="w-5 h-5 text-warn" /></div>
                                <div className="mt-1 font-display text-2xl font-extrabold tabular-nums">{pending}</div>
                                <div className="text-xs text-fg-muted">Sent automatically when online</div>
                            </Link>
                        )}
                        {isAdmin && bundle && (
                            <Card className="p-4 space-y-2">
                                <div className="flex items-center justify-between"><CardLabel>Event status</CardLabel>{bundle.event.isDemo && <Tag tone="violet">DEMO</Tag>}</div>
                                <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-sm">
                                    <dt className="text-fg-muted">Matches played</dt><dd className="tabular-nums text-right">{playedCount} / {bundle.matches.length}</dd>
                                    <dt className="text-fg-muted">Teams</dt><dd className="tabular-nums text-right">{bundle.teams.length}</dd>
                                    <dt className="text-fg-muted">Assignments</dt><dd className="tabular-nums text-right">{bundle.assignments.length}</dd>
                                    <dt className="text-fg-muted">TBA sync</dt><dd className="text-right">{fmtRelative(bundle.event.tbaSyncedAt)}</dd>
                                </dl>
                                <div className="grid grid-cols-2 gap-2 pt-1">
                                    <TileLink href="/drive-team" icon={TruckIcon} title="Drive team" className="p-3" />
                                    <TileLink href="/teams" icon={UsersIcon} title="Teams" accent="violet" className="p-3" />
                                    <TileLink href="/matches" icon={CalendarDaysIcon} title="Matches" accent="violet" className="p-3" />
                                    <TileLink href="/admin" icon={ShieldCheckIcon} title="Admin" accent="danger" className="p-3" />
                                </div>
                            </Card>
                        )}
                        {fromCache && <p className="text-xs text-fg-subtle px-1">Schedule saved on this device · updated {fmtRelative(bundle?.fetchedAt)}</p>}
                    </aside>
                </div>
            </PageBody>
        </div>
    );
}
