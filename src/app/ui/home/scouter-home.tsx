'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { WrenchScrewdriverIcon, CloudArrowUpIcon, ArrowPathIcon, QrCodeIcon, SignalSlashIcon, CheckCircleIcon, ExclamationTriangleIcon } from '@heroicons/react/24/outline';
import { PageHeader, PageBody } from '@/app/ui/primitives/page-header';
import { Card, CardLabel } from '@/app/ui/primitives/card';
import { Button } from '@/app/ui/primitives/button';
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
import { currentMatch } from '@/app/lib/schedule';
import { matchLabel } from '@/app/lib/types';
import { useDraftIds, useOutbox, matchDraftId } from '@/app/lib/offline/use-outbox';
import { isUnsent } from '@/app/lib/offline/outbox';
import { useOfflineReady } from '@/app/lib/offline/use-offline-ready';
import { useSync } from '@/app/lib/offline/use-sync';
import { QrHandoffDialog } from '@/app/ui/scout/qr-handoff';
import { fmtRelative } from '@/app/lib/format';

/** Scouter home: my next match, my breaks, my progress. */
export function ScouterHome() {
    const { session } = useSession();
    const { bundle, loading, noEvent, refresh, fromCache } = useBundle();
    const drafts = useDraftIds();
    const outbox = useOutbox();
    const { online, lastError } = useSync();
    const offline = useOfflineReady();
    const [qr, setQr] = useState<string[] | null>(null);
    // This scouter's reports that have not reached the team yet (a shared phone may hold someone else's too).
    const mine = useMemo(() => outbox.filter(r => isUnsent(r) && r.report.source !== 'qr' && (r.scouterId === undefined || r.scouterId === session?.scouterId)), [outbox, session]);
    const pending = mine.length;

    const plan = useMemo(() => (bundle && session ? shiftPlan(bundle, session.scouterId) : null), [bundle, session]);
    const { data: stats } = useScouterStats();
    const draftFor = (k: string, st: string) => (bundle ? drafts.has(matchDraftId(bundle.event.id, k, st)) : false);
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
                                <ShiftCard plan={plan} timezone={bundle.event.timezone} hasDraft={draftFor} created={!!bundle.event.assignmentsCreatedAt || bundle.event.isDemo} />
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
                            <div className="rounded-2xl border border-warn/30 bg-warn/[0.07] p-4 space-y-3" data-testid="unsent-card">
                                <Link href="/uploads" className="focus-ring block rounded-xl">
                                    <div className="flex items-center justify-between"><CardLabel className="text-warn">Not sent yet</CardLabel><CloudArrowUpIcon className="w-5 h-5 text-warn" aria-hidden="true" /></div>
                                    <div className="mt-1 font-display text-2xl font-extrabold tabular-nums">{pending} <span className="text-base font-semibold text-fg-muted">report{pending === 1 ? '' : 's'}</span></div>
                                    <div className="text-xs text-fg-muted">{!online ? 'Safe on this phone · sent automatically when you have signal' : lastError ? 'Weak signal · safe on this phone, still trying' : 'Sending now'}</div>
                                </Link>
                                <Button variant="outline" className="w-full" onClick={() => setQr(mine.map(r => r.id))}><QrCodeIcon className="w-5 h-5" /> Show QR for a lead</Button>
                            </div>
                        )}
                        <OfflineReadyLine ready={offline.ready} worker={offline.worker} iosTab={offline.iosTab} persisted={offline.persisted} lowSpace={offline.lowSpace} online={online} />
                        {bundle && <p className="text-xs text-fg-subtle px-1" data-testid="schedule-age">Schedule {fromCache ? 'saved on this device · ' : ''}updated {fmtRelative(bundle.fetchedAt)}</p>}
                    </aside>
                </div>
            </PageBody>
            {qr && <QrHandoffDialog ids={qr} onClose={() => setQr(null)} />}
        </div>
    );
}

/** "Ready offline" check a lead can glance at before scouters walk into a stadium with no signal. */
function OfflineReadyLine({ ready, worker, iosTab, persisted, lowSpace, online }: { ready: boolean; worker: boolean; iosTab: boolean; persisted: boolean | null; lowSpace: boolean; online: boolean }) {
    // The service worker is off in dev builds: nothing to report there.
    if (process.env.NODE_ENV !== 'production' && !worker) return null;
    return (
        <div className="px-1 space-y-1" data-testid="offline-ready" data-ready={ready}>
            <p className={`text-xs flex items-center gap-1.5 ${ready ? 'text-brand' : 'text-warn'}`}>
                {ready ? <CheckCircleIcon className="w-4 h-4" aria-hidden="true" /> : online ? <ExclamationTriangleIcon className="w-4 h-4" aria-hidden="true" /> : <SignalSlashIcon className="w-4 h-4" aria-hidden="true" />}
                {ready ? 'Ready to scout offline' : online ? 'Getting ready for offline… keep the app open a moment' : 'Not ready for offline: open the app once with signal'}
            </p>
            {iosTab && !persisted && <p className="text-xs text-fg-subtle">On iPhone, tap Share → Add to Home Screen so saved reports are never cleared.</p>}
            {!iosTab && persisted === false && <p className="text-xs text-fg-subtle" data-testid="storage-not-kept">This browser may clear saved reports if the phone runs out of space. Install the app (browser menu → Add to Home screen) to keep them safe.</p>}
            {lowSpace && <p className="text-xs text-warn flex items-center gap-1.5" role="alert"><ExclamationTriangleIcon className="w-4 h-4 shrink-0" aria-hidden="true" /> This phone is almost out of storage. Free some space so reports can be saved.</p>}
        </div>
    );
}
