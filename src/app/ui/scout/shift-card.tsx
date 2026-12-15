'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import clsx from 'clsx';
import { PlayCircleIcon, ClockIcon, BellAlertIcon, CheckBadgeIcon, ClipboardDocumentCheckIcon, ChevronRightIcon } from '@heroicons/react/24/outline';
import { StationBadge } from './station-badge';
import type { ShiftPlan } from '@/app/lib/shift-plan';
import { matchLabel } from '@/app/lib/types';
import { fmtTime } from '@/app/lib/format';
import { slotHref } from '@/app/lib/routes';

const TIPS = ['Drink some water', 'Charge your phone', 'Check Pending uploads', 'Stretch your legs', 'Grab a snack', 'Watch the next match from the stands'];

/** Live minutes until an ISO time, re-rendering every 20 s. */
function useMinutesUntil(iso: string | null | undefined) {
    const [now, setNow] = useState(() => Date.now());
    useEffect(() => { const t = setInterval(() => setNow(Date.now()), 20_000); return () => clearInterval(t); }, []);
    if (!iso) return null;
    return Math.max(0, Math.round((new Date(iso).getTime() - now) / 60_000));
}

const fmtCountdown = (min: number) => (min >= 60 ? `${Math.floor(min / 60)}h ${String(min % 60).padStart(2, '0')}m` : `${min} min`);

/** The scouter's status right now: scouting, get ready, on break (with countdown) or done. */
export function ShiftCard({ plan, timezone, hasDraft, created = true }: { plan: ShiftPlan; timezone?: string | null; hasDraft?: (matchKey: string, station: string) => boolean; /** false until the lead created the assignments */ created?: boolean }) {
    const s = plan.status;
    const nextIso = s.kind === 'soon' || s.kind === 'break' ? s.slot.match.predictedTime ?? s.slot.match.scheduledTime : null;
    const minutes = useMinutesUntil(nextIso);
    const [tip] = useState(() => TIPS[Math.floor(Math.random() * TIPS.length)]);

    if (s.kind === 'none' || s.kind === 'done') {
        return (
            <section aria-label="Your shift" data-testid="shift-card" data-status={s.kind} className="rounded-2xl border border-line/[0.08] bg-surface p-4 sm:p-5">
                <div className="flex items-center gap-3">
                    <span className="flex w-11 h-11 items-center justify-center rounded-xl bg-brand/15"><CheckBadgeIcon className="w-6 h-6 text-brand" aria-hidden="true" /></span>
                    <div className="min-w-0">
                        <h2 className="font-display text-lg font-bold tracking-tight">{s.kind === 'none' ? 'No assignments yet' : 'Shift complete'}</h2>
                        <p className="text-sm text-fg-muted">{s.kind === 'none' ? (created ? 'You have no matches at this event. Every robot you scout still earns XP.' : 'Your matches appear here when the scouting lead creates the assignments. Meanwhile, every robot you scout earns XP.') : 'Nice work. Scout any match for bonus XP, or help with pit scouting.'}</p>
                    </div>
                </div>
                <Link href="/scout" className="focus-ring mt-4 inline-flex items-center gap-2 h-11 px-4 rounded-lg bg-brand text-on-brand font-semibold text-sm hover:bg-[#3ad571]"><ClipboardDocumentCheckIcon className="w-5 h-5" /> Pick any match</Link>
            </section>
        );
    }

    const slot = s.slot;
    const href = slotHref(slot.match.key, slot.station);
    const draft = hasDraft?.(slot.match.key, slot.station);
    const mins = s.kind === 'now' ? null : minutes ?? s.minutesAway;

    if (s.kind === 'break') {
        const start = s.breakStartedAt ? new Date(s.breakStartedAt).getTime() : null, end = s.breakEndsAt ? new Date(s.breakEndsAt).getTime() : null;
        const pct = start !== null && end !== null && end > start ? Math.min(100, Math.max(0, ((Date.now() - start) / (end - start)) * 100)) : null;
        return (
            <section aria-label="Your shift" data-testid="shift-card" data-status="break" className="relative overflow-hidden rounded-2xl border border-info/25 bg-surface p-4 sm:p-5">
                <div className="pointer-events-none absolute -top-12 -right-12 h-40 w-40 rounded-full bg-gradient-to-br from-info/25 blur-3xl" aria-hidden="true" />
                <div className="relative flex items-start gap-4">
                    <span className="flex w-12 h-12 items-center justify-center rounded-xl bg-info/15 shrink-0"><ClockIcon className="w-7 h-7 text-info" aria-hidden="true" /></span>
                    <div className="min-w-0 flex-1">
                        <div className="text-[11px] sm:text-xs uppercase tracking-wider font-semibold text-info">Break time</div>
                        <div className="mt-0.5 font-display text-[30px] sm:text-[36px] font-extrabold tracking-tight leading-none tabular-nums" data-testid="break-countdown">
                            {mins !== null ? fmtCountdown(mins) : `${s.matchesAway} matches`}
                        </div>
                        <p className="mt-1 text-sm text-fg-muted">
                            Back on <strong className="text-fg">{matchLabel(slot.match)}</strong> · {s.matchesAway} matches away{nextIso ? ` · ${fmtTime(nextIso, timezone)}` : ''}. {tip}.
                        </p>
                    </div>
                </div>
                {pct !== null && (
                    <div className="relative mt-4 h-1.5 rounded-full bg-surface-3 overflow-hidden" role="progressbar" aria-label="Break elapsed" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}>
                        <div className="h-full bg-info rounded-full" style={{ width: `${pct}%` }} />
                    </div>
                )}
                <div className="relative mt-3 flex items-center gap-2 text-sm text-fg-muted">
                    <span>Next:</span><StationBadge station={slot.station} size="sm" /><span className="font-display font-bold tabular-nums text-fg">{slot.team}</span>
                </div>
            </section>
        );
    }

    const now = s.kind === 'now';
    return (
        <Link href={href} data-testid="shift-card" data-status={s.kind} aria-label={`Scout ${matchLabel(slot.match)} ${slot.station.replace(/(\D)(\d)/, '$1 $2')} team ${slot.team}`}
            className={clsx('focus-ring group relative block overflow-hidden rounded-2xl border bg-surface p-4 sm:p-5 transition-colors hover:bg-surface-2', now ? 'border-brand/50 shadow-glow' : 'border-warn/40')}>
            <div className={clsx('pointer-events-none absolute -top-12 -right-12 h-40 w-40 rounded-full bg-gradient-to-br blur-3xl', now ? 'from-brand/30' : 'from-warn/25')} aria-hidden="true" />
            <div className="relative flex items-center gap-4">
                <div className="min-w-0 flex-1">
                    <div className={clsx('flex items-center gap-1.5 text-[11px] sm:text-xs uppercase tracking-wider font-semibold', now ? 'text-brand' : 'text-warn')}>
                        {now ? <PlayCircleIcon className="w-4 h-4" aria-hidden="true" /> : <BellAlertIcon className="w-4 h-4 motion-safe:animate-pulse" aria-hidden="true" />}
                        {now ? "You're up now" : `Get ready · ${s.matchesAway === 1 ? 'next match' : `${s.matchesAway} matches away`}${mins !== null ? ` · ${fmtCountdown(mins)}` : ''}`}
                    </div>
                    <div className="mt-1.5 flex items-center gap-2.5">
                        <span className="font-semibold text-fg-muted">{matchLabel(slot.match)}</span>
                        <StationBadge station={slot.station} size="lg" />
                        <span className="font-display text-[32px] sm:text-[38px] font-extrabold tabular-nums tracking-tight leading-none">{slot.team}</span>
                    </div>
                </div>
                <span className={clsx('inline-flex items-center gap-1.5 h-11 px-4 rounded-lg font-semibold text-sm shrink-0', draft ? 'bg-warn/15 text-warn' : 'bg-brand text-on-brand')}>
                    {draft ? 'Resume' : 'Scout'} <ChevronRightIcon className="w-4 h-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                </span>
            </div>
        </Link>
    );
}
