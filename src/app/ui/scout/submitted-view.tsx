'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useLiveQuery } from 'dexie-react-hooks';
import { CheckCircleIcon, ClipboardDocumentCheckIcon, HomeIcon } from '@heroicons/react/24/outline';
import { Card } from '@/app/ui/primitives/card';
import { QrCodes, useHandoffChunks } from '@/app/ui/scout/qr-codes';
import { QrHandoffDialog } from '@/app/ui/scout/qr-handoff';
import { isUnsent } from '@/app/lib/offline/outbox';
import { gameForYear } from '@/game';
import { PageHeader, PageBody } from '@/app/ui/primitives/page-header';
import { Button } from '@/app/ui/primitives/button';
import { CardLabel } from '@/app/ui/primitives/card';
import { SyncBadge } from '@/app/ui/shell/sync-badge';
import { MatchCard } from '@/app/ui/scout/match-card';
import { db } from '@/app/lib/offline/db';
import { retryOne } from '@/app/lib/offline/outbox';
import { useSync } from '@/app/lib/offline/use-sync';
import { useBundle } from '@/app/lib/offline/use-bundle';
import { useSession } from '@/app/lib/auth/use-session';
import { nextSlotsFor } from '@/app/lib/schedule';
import type { MatchReportInput } from '@/app/lib/types';
import { xpForReport, levelFor, XP } from '@/app/lib/gamification/score';
import { cachedMe } from '@/app/lib/hooks/use-scouter-stats';
import { SparklesIcon } from '@heroicons/react/24/solid';

/** With signal, how long to wait for the upload before offering the QR handoff anyway. */
export const INLINE_QR_AFTER_MS = 10_000;

/** The "report saved" screen; rendered inline by the form (works offline) and by /scout/submitted for deep links. */
export function Submitted({ id }: { id: string }) {
    const item = useLiveQuery(() => db().outbox.get(id), [id]);
    const { online, syncNow } = useSync();
    const { bundle } = useBundle();
    const { session } = useSession();
    const report = item?.report as MatchReportInput | undefined;
    const game = useMemo(() => (bundle ? gameForYear(bundle.event.year) : null), [bundle]);
    const derived = useMemo(() => {
        if (!game || !report) return null;
        const p = game.answersSchema.safeParse(report.data);
        return p.success ? game.computeDerived(p.data) : null;
    }, [game, report]);
    const gained = report ? xpForReport(report.data) : 0;
    const [before] = useState(() => cachedMe());
    const levelUp = before && gained ? levelFor(before.xp + gained).level > before.level.level ? levelFor(before.xp + gained) : null : null;
    // QR handoff shows by itself while the report has not reached the team: right away with no signal,
    // or after INLINE_QR_AFTER_MS when there is signal but the upload has not finished.
    const [waitedLong, setWaitedLong] = useState(false);
    useEffect(() => { const t = setTimeout(() => setWaitedLong(true), INLINE_QR_AFTER_MS); return () => clearTimeout(t); }, []);
    const showQr = !!item && isUnsent(item) && !item.handoff?.confirmedAt && (!online || waitedLong);
    const chunks = useHandoffChunks(showQr ? [id] : [], session ? { id: session.scouterId, name: session.name } : null);
    const [confirming, setConfirming] = useState(false);

    const next = useMemo(() => {
        if (!bundle || !session) return undefined;
        return nextSlotsFor(bundle, session.scouterId).find(s => s.match.key !== report?.matchKey);
    }, [bundle, session, report]);

    return (
        <div className="flex flex-col h-full">
            <PageHeader title="Report saved" back={{ href: '/', label: 'Home' }} />
            <PageBody>
                <div className="max-w-md w-full mx-auto text-center space-y-4 animate-pop-in">
                    <span className="mx-auto flex w-16 h-16 items-center justify-center rounded-full bg-brand/15"><CheckCircleIcon className="w-9 h-9 text-brand" /></span>
                    <div>
                        <h2 className="font-display text-2xl font-bold tracking-tight">{item?.label ?? 'Saved'}</h2>
                        <div className="mt-2 flex justify-center">
                            {item ? <SyncBadge status={item.status} online={online} handoff={item.handoff} onRetry={() => { retryOne(item.id); syncNow(); }} /> : <span className="text-sm text-fg-muted">Looking for the report…</span>}
                        </div>
                        {item?.lastError && item.status === 'rejected' && <p className="mt-1 text-xs text-danger">{item.lastError}</p>}
                        {gained > 0 && (
                            <div className="mt-3 flex flex-col items-center gap-2">
                                <span data-testid="xp-gain" className="inline-flex items-center gap-1.5 h-9 px-4 rounded-full bg-brand/15 text-brand font-display font-extrabold text-lg tabular-nums animate-pop-in">
                                    <SparklesIcon className="w-5 h-5" aria-hidden="true" /> +{gained} XP
                                </span>
                                <span className="text-xs text-fg-muted">Count carefully: accuracy earns up to +{XP.accuracyMax} more once the match is checked</span>
                                {levelUp && <span className="rounded-xl border border-warn/40 bg-warn/10 px-4 py-2 text-sm font-semibold text-warn animate-fade-up">Level up: level {levelUp.level}, {levelUp.title}</span>}
                            </div>
                        )}
                        {report?.flags?.length ? <p className="mt-2 text-xs text-warn">Flagged for a lead to check: {report.flags.join(' · ')}</p> : null}
                    </div>
                    {showQr && (
                        <Card className="p-4 text-left space-y-3" data-testid="inline-qr">
                            <div>
                                <CardLabel>Hand off by QR</CardLabel>
                                <p className="text-sm text-fg-muted mt-1">Walk outside to send, or let a lead scan this on Manage → Scan QR.</p>
                            </div>
                            <div className="max-w-[280px] mx-auto"><QrCodes chunks={chunks} label="Report QR code" /></div>
                            <Button variant="outline" className="w-full" onClick={() => setConfirming(true)}><CheckCircleIcon className="w-5 h-5" /> Scan lead&apos;s confirmation</Button>
                        </Card>
                    )}
                    {confirming && <QrHandoffDialog ids={[id]} startConfirming onClose={() => setConfirming(false)} />}
                    {derived && game && (
                        <div className="grid grid-cols-4 gap-2 text-left">
                            {game.summaryCards.map(c => (
                                <div key={c.key} className="rounded-2xl border border-line/[0.08] bg-surface px-3 py-2.5">
                                    <div className="text-[10px] uppercase tracking-wider font-semibold text-fg-muted truncate">{game.metrics.find(m => m.key === c.metric)?.shortLabel ?? game.metrics.find(m => m.key === c.metric)?.label ?? c.metric}</div>
                                    <div className="font-display text-xl font-extrabold tabular-nums">{derived[c.metric] ?? 0}</div>
                                </div>
                            ))}
                        </div>
                    )}
                    {next ? (
                        <div className="text-left space-y-2">
                            <CardLabel>Your next match</CardLabel>
                            <MatchCard match={next.match} station={next.station} team={next.team} timezone={bundle?.event.timezone} highlight />
                        </div>
                    ) : (
                        <p className="text-sm text-fg-muted">No more assignments right now.</p>
                    )}
                    <div className="flex flex-col sm:flex-row gap-2 justify-center">
                        <Link href="/scout"><Button variant="outline" size="lg"><ClipboardDocumentCheckIcon className="w-5 h-5" /> Pick any match</Button></Link>
                        <Link href="/"><Button variant="ghost" size="lg"><HomeIcon className="w-5 h-5" /> Home</Button></Link>
                    </div>
                </div>
            </PageBody>
        </div>
    );
}
