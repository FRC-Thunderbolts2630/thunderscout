'use client';

import clsx from 'clsx';
import { MoonIcon, PauseCircleIcon } from '@heroicons/react/24/outline';
import { MatchSlotRow } from './match-card';
import { StationBadge } from './station-badge';
import type { ShiftSegment } from '@/app/lib/shift-plan';
import { matchLabel } from '@/app/lib/types';
import { fmtTime } from '@/app/lib/format';

const breakLength = (min: number | null, matches: number) => {
    const count = matches ? `${matches} match${matches === 1 ? '' : 'es'}` : 'field pause';
    if (min === null) return count;
    return `${min >= 60 ? `${Math.floor(min / 60)}h ${min % 60}m` : `${min} min`} · ${count}`;
};

/** My remaining matches with the breaks between them. */
export function ShiftTimeline({ segments, timezone, hasDraft, readOnly }: { segments: ShiftSegment[]; timezone?: string | null; hasDraft?: (k: string, s: string) => boolean; readOnly?: boolean }) {
    if (segments.length === 0) return null;
    return (
        <ol className="relative space-y-1" aria-label="Your shift timeline">
            {segments.map((seg, i) => seg.type === 'match' ? (
                <li key={`m${seg.match.key}`} className="relative">
                    {readOnly ? (
                        <div className="flex items-center gap-3 h-12 px-3 rounded-xl bg-surface-3/40">
                            <span className="w-14 font-semibold text-sm">{matchLabel(seg.match)}</span>
                            <StationBadge station={seg.station} size="sm" />
                            <span className="font-display font-bold tabular-nums">{seg.team}</span>
                            <span className="ml-auto text-sm text-fg-muted tabular-nums">{fmtTime(seg.match.predictedTime ?? seg.match.scheduledTime, timezone)}</span>
                        </div>
                    ) : <MatchSlotRow match={seg.match} station={seg.station} team={seg.team} timezone={timezone} hasDraft={hasDraft?.(seg.match.key, seg.station)} />}
                </li>
            ) : (
                <li key={`b${i}`} data-testid="shift-break" className={clsx('flex items-center gap-3 px-3 py-2 rounded-xl border border-dashed text-sm', seg.long ? 'border-violet-400/30 bg-violet-400/[0.06]' : 'border-info/25 bg-info/[0.05]')}>
                    {seg.long ? <MoonIcon className="w-5 h-5 text-violet-300 shrink-0" aria-hidden="true" /> : <PauseCircleIcon className="w-5 h-5 text-info shrink-0" aria-hidden="true" />}
                    <span className="min-w-0 flex-1">
                        <span className="font-semibold whitespace-nowrap">{seg.long ? 'Long break' : 'Break'}</span>
                        <span className="block text-xs text-fg-muted">{breakLength(seg.minutes, seg.matches.length)}</span>
                    </span>
                    <span className="shrink-0 text-xs text-fg-subtle tabular-nums whitespace-nowrap">
                        {seg.matches.length ? <>{matchLabel(seg.matches[0])}{seg.matches.length > 1 ? `–${matchLabel(seg.matches[seg.matches.length - 1])}` : ''}</> : `until ${fmtTime(seg.endsAt, timezone)}`}
                    </span>
                </li>
            ))}
        </ol>
    );
}
