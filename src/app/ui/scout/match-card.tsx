'use client';

import clsx from 'clsx';
import Link from 'next/link';
import { ChevronRightIcon, PlayCircleIcon, PencilSquareIcon } from '@heroicons/react/24/outline';
import { StationBadge } from './station-badge';
import { matchLabel, type Match, type Station } from '@/app/lib/types';
import { fmtTime, fmtUntil } from '@/app/lib/format';
import { slotHref } from '@/app/lib/routes';

/** Big "next up" card: match, station, team, scout button. */
export function MatchCard({ match, station, team, timezone, hasDraft, highlight, href }: {
    match: Match; station: Station; team: number; timezone?: string | null; hasDraft?: boolean; highlight?: boolean; href?: string;
}) {
    const when = match.predictedTime ?? match.scheduledTime;
    const to = href ?? slotHref(match.key, station);
    return (
        <Link
            href={to}
            data-testid="match-card" data-match={match.key} data-station={station}
            aria-label={`Scout ${matchLabel(match)} ${station.replace(/(\D)(\d)/, '$1 $2')} team ${team}`}
            className={clsx(
                'focus-ring group relative block rounded-2xl border bg-surface p-4 transition-colors overflow-hidden',
                highlight ? 'border-brand/40 shadow-glow hover:bg-surface-2' : 'border-line/[0.08] hover:border-brand/40 hover:bg-surface-2'
            )}
        >
            {highlight && <div className="pointer-events-none absolute -top-10 -right-10 h-28 w-28 rounded-full bg-gradient-to-br from-brand/25 blur-2xl" aria-hidden="true" />}
            <div className="relative flex items-center gap-3">
                <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 text-[11px] sm:text-xs uppercase tracking-wider font-semibold text-fg-muted">
                        <span>{matchLabel(match)}</span>
                        {when && <span className="normal-case tracking-normal font-medium text-fg-subtle">· {fmtTime(when, timezone)} · {fmtUntil(when)}</span>}
                    </div>
                    <div className="mt-1 flex items-center gap-2.5">
                        <StationBadge station={station} size="lg" />
                        <span className="font-display text-[28px] sm:text-[34px] font-extrabold tabular-nums tracking-tight leading-none">{team}</span>
                    </div>
                </div>
                <span className={clsx('inline-flex items-center gap-1.5 h-10 px-3.5 rounded-lg font-semibold text-sm shrink-0', hasDraft ? 'bg-warn/15 text-warn' : 'bg-brand text-on-brand')}>
                    {hasDraft ? <><PencilSquareIcon className="w-4 h-4" /> Resume</> : <><PlayCircleIcon className="w-4 h-4" /> Scout</>}
                    <ChevronRightIcon className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
                </span>
            </div>
        </Link>
    );
}

/** Compact row for the "next matches" list. */
export function MatchSlotRow({ match, station, team, timezone, hasDraft }: { match: Match; station: Station; team: number; timezone?: string | null; hasDraft?: boolean }) {
    const when = match.predictedTime ?? match.scheduledTime;
    return (
        <Link href={slotHref(match.key, station)} data-testid="match-slot" data-match={match.key}
            aria-label={`Scout ${matchLabel(match)} ${station.replace(/(\D)(\d)/, '$1 $2')} team ${team}`}
            className="focus-ring flex items-center gap-3 h-14 px-3 rounded-xl hover:bg-surface-3 transition-colors">
            <span className="w-12 font-semibold text-sm">{matchLabel(match)}</span>
            <StationBadge station={station} size="sm" />
            <span className="font-display font-bold tabular-nums text-lg">{team}</span>
            {hasDraft && <span className="w-1.5 h-1.5 rounded-full bg-warn" aria-label="Draft in progress" />}
            <span className="ml-auto text-sm text-fg-muted tabular-nums">{when ? fmtTime(when, timezone) : ''}</span>
            <ChevronRightIcon className="w-4 h-4 text-fg-subtle" aria-hidden="true" />
        </Link>
    );
}
