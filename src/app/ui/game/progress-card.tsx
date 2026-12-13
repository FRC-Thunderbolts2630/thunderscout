'use client';

import Link from 'next/link';
import { TrophyIcon, ChevronRightIcon } from '@heroicons/react/24/outline';
import { CardLabel } from '@/app/ui/primitives/card';
import { BadgeChip, LevelRing, StreakChip, XpBar } from './game-bits';
import type { StatsResponse } from '@/app/lib/hooks/use-scouter-stats';

/** My level, XP, streak, rank and badges. */
export function ProgressCard({ data }: { data: StatsResponse | null }) {
    const me = data?.me;
    if (!data || !me) {
        return (
            <div className="rounded-2xl border border-line/[0.08] bg-surface p-4" aria-busy="true">
                <div className="flex items-center gap-3"><div className="skeleton w-16 h-16 rounded-full" /><div className="flex-1 space-y-2"><div className="skeleton h-4 w-24" /><div className="skeleton h-2 w-full" /></div></div>
            </div>
        );
    }
    const total = data.leaderboard.length;
    return (
        <section aria-label="Your progress" data-testid="progress-card" className="rounded-2xl border border-line/[0.08] bg-surface p-4 space-y-3">
            <div className="flex items-center gap-3">
                <LevelRing level={me.level} />
                <div className="min-w-0 flex-1">
                    <CardLabel>Your level</CardLabel>
                    <div className="font-display text-xl font-bold tracking-tight">{me.level.title}</div>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        <StreakChip streak={me.streak} best={me.bestStreak} />
                        <span className="inline-flex items-center gap-1 h-7 rounded-full px-2.5 text-xs font-semibold bg-surface-3/70 text-fg-muted"><TrophyIcon className="w-3.5 h-3.5" aria-hidden="true" />#{me.rank} of {total}</span>
                    </div>
                </div>
            </div>
            <XpBar level={me.level} xp={me.xp} />
            <dl className="grid grid-cols-3 gap-2 text-center">
                <div className="rounded-xl bg-surface-3/40 py-2"><dt className="text-[10px] uppercase tracking-wider text-fg-muted">Reports</dt><dd className="font-display text-lg font-bold tabular-nums">{me.reports}</dd></div>
                <div className="rounded-xl bg-surface-3/40 py-2"><dt className="text-[10px] uppercase tracking-wider text-fg-muted">On time</dt><dd className="font-display text-lg font-bold tabular-nums">{me.assignedPlayed ? `${me.assignedPlayed - me.missed}/${me.assignedPlayed}` : '–'}</dd></div>
                <div className="rounded-xl bg-surface-3/40 py-2"><dt className="text-[10px] uppercase tracking-wider text-fg-muted">To go</dt><dd className="font-display text-lg font-bold tabular-nums">{me.upcoming}</dd></div>
            </dl>
            <div className="flex flex-wrap gap-1.5" aria-label="Badges">
                {data.rules.badges.map(b => <BadgeChip key={b.id} {...b} earned={me.badges.includes(b.id)} compact />)}
            </div>
            <Link href="/leaderboard" className="focus-ring flex items-center justify-between h-11 px-3 -mx-1 rounded-lg text-sm font-semibold text-brand hover:bg-brand/10">Leaderboard <ChevronRightIcon className="w-4 h-4" aria-hidden="true" /></Link>
        </section>
    );
}

/** One-line level / XP / streak strip for phones, right under the shift card. */
export function ProgressStrip({ data }: { data: StatsResponse | null }) {
    const me = data?.me;
    if (!me) return null;
    return (
        <Link href="/leaderboard" data-testid="progress-strip" className="focus-ring flex items-center gap-3 rounded-2xl border border-line/[0.08] bg-surface px-3 py-2.5 hover:bg-surface-2">
            <LevelRing level={me.level} size={44} />
            <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 text-sm"><span className="font-semibold">{me.level.title}</span><span className="text-fg-muted">#{me.rank} of {data!.leaderboard.length}</span></div>
                <div className="mt-1"><XpBar level={me.level} xp={me.xp} /></div>
            </div>
            <StreakChip streak={me.streak} best={me.bestStreak} />
        </Link>
    );
}
