'use client';

import clsx from 'clsx';
import Link from 'next/link';
import { TeamChip } from './team-chip';
import { matchLabel, type Match } from '@/app/lib/types';
import { fmtTime } from '@/app/lib/format';
import { isPlayed } from '@/app/lib/schedule';

/** Schedule row: label, time, red trio, blue trio, result. */
export function MatchListRow({ match, ourTeam, timezone, href, trailing }: { match: Match; ourTeam: number; timezone?: string | null; href?: string; trailing?: React.ReactNode }) {
    const played = isPlayed(match);
    const when = match.predictedTime ?? match.scheduledTime;
    const ours = match.redTeams.includes(ourTeam) || match.blueTeams.includes(ourTeam);
    const body = (
        <>
            <div className="w-14 shrink-0">
                <div className="font-semibold text-sm">{matchLabel(match)}</div>
                <div className="text-[11px] text-fg-subtle tabular-nums">{when ? fmtTime(when, timezone) : ''}</div>
            </div>
            <div className="flex-1 min-w-0 flex flex-wrap items-center gap-1">
                {match.redTeams.map(t => <TeamChip key={`r${t}`} team={t} alliance="red" ours={t === ourTeam} size="sm" />)}
                <span className="mx-1 text-fg-subtle text-xs">vs</span>
                {match.blueTeams.map(t => <TeamChip key={`b${t}`} team={t} alliance="blue" ours={t === ourTeam} size="sm" />)}
            </div>
            <div className="w-20 shrink-0 text-right tabular-nums text-sm">
                {played ? (
                    <span>
                        <span className={clsx(match.winningAlliance === 'red' ? 'text-danger font-bold' : 'text-fg-muted')}>{match.redScore}</span>
                        <span className="text-fg-subtle"> – </span>
                        <span className={clsx(match.winningAlliance === 'blue' ? 'text-info font-bold' : 'text-fg-muted')}>{match.blueScore}</span>
                    </span>
                ) : <span className="text-fg-subtle text-xs">upcoming</span>}
            </div>
            {trailing}
        </>
    );
    const cls = clsx('flex items-center gap-3 px-3 sm:px-4 min-h-[56px] py-2 border-b border-line/[0.06] last:border-b-0', ours && 'bg-brand/[0.04]', href && 'focus-ring hover:bg-surface-2 transition-colors');
    return href
        ? <Link href={href} data-testid="match-row" data-match={match.key} data-played={played} className={cls}>{body}</Link>
        : <div data-testid="match-row" data-match={match.key} data-played={played} className={cls}>{body}</div>;
}
