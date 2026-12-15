'use client';

import clsx from 'clsx';
import { TrophyIcon, ArrowPathIcon } from '@heroicons/react/24/outline';
import { PageHeader, PageBody } from '@/app/ui/primitives/page-header';
import { Button } from '@/app/ui/primitives/button';
import { Card, CardLabel } from '@/app/ui/primitives/card';
import { EmptyState } from '@/app/ui/primitives/empty-state';
import { SkeletonRows } from '@/app/ui/primitives/skeleton';
import { BadgeChip, BADGE_ICONS, LevelRing, displayName } from '@/app/ui/game/game-bits';
import { useScouterStats } from '@/app/lib/hooks/use-scouter-stats';
import { useSession } from '@/app/lib/auth/use-session';
import type { ScouterStats } from '@/app/lib/hooks/use-scouter-stats';

/** Accuracy comes from SPR; a copy cached on the phone before this was added has no accuracy fields. */
const accuracyTone = (a: number) => (a >= 85 ? 'text-brand' : a >= 65 ? 'text-fg' : 'text-warn');
const accuracyTitle = (s: ScouterStats) => (s.accuracy != null
    ? `SPR ${s.spr} over ${s.checked} checked matches · +${s.accuracyXp} XP`
    : `${s.checked ?? 0} checked matches so far`);

const PODIUM = ['from-warn/30 border-warn/40', 'from-fg-muted/25 border-line/20', 'from-orange-400/20 border-orange-400/30'];

export default function LeaderboardPage() {
    const { data, loading, refresh } = useScouterStats();
    const { session } = useSession();
    const board = data?.leaderboard ?? [];
    const top = board.slice(0, 3);
    return (
        <div className="flex flex-col h-full">
            <PageHeader title="Leaderboard" back={{ href: '/', label: 'Home' }} primary={<Button variant="outline" onClick={refresh}><ArrowPathIcon className="w-4 h-4" /><span className="hidden sm:inline">Refresh</span></Button>} />
            <PageBody>
                <div className="max-w-4xl w-full mx-auto space-y-4">
                    {loading && !data && <SkeletonRows rows={6} />}
                    {data && board.length === 0 && <EmptyState compact icon={TrophyIcon} title="No scores yet" description="Submit a match report to get on the board." />}
                    {top.length > 0 && (
                        <div className="grid grid-cols-3 gap-2.5 sm:gap-3 items-end">
                            {[1, 0, 2].map(i => top[i] && (
                                <div key={top[i].scouterId} data-testid="podium" className={clsx('relative overflow-hidden rounded-2xl border bg-surface p-3 sm:p-4 text-center', PODIUM[i], i === 0 ? 'pb-6 sm:pb-8' : '')}>
                                    <div className={clsx('pointer-events-none absolute inset-x-0 -top-10 h-24 bg-gradient-to-b blur-2xl', PODIUM[i].split(' ')[0])} aria-hidden="true" />
                                    <div className="relative">
                                        <div className="font-display text-2xl font-extrabold text-fg-muted">#{top[i].rank}</div>
                                        <LevelRing level={top[i].level} size={i === 0 ? 72 : 56} className="mx-auto mt-1" />
                                        <div className="mt-2 font-semibold truncate">{displayName(top[i].name)}</div>
                                        <div className="text-xs text-fg-muted">{top[i].level.title}</div>
                                        <div className="mt-1 font-display text-lg font-extrabold tabular-nums text-brand">{top[i].xp} XP</div>
                                        {top[i].accuracy != null && <div className="text-xs text-fg-muted tabular-nums" title={accuracyTitle(top[i])}>{top[i].accuracy}% accurate</div>}
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                    {board.length > 0 && (
                        <Card className="overflow-hidden" as="section">
                            <table className="w-full text-sm" aria-label="All scouters">
                                <thead><tr className="h-10 bg-surface-2 text-[11px] uppercase tracking-wider text-fg-muted">
                                    <th className="px-3 text-left w-12">#</th><th className="px-2 text-left">Scouter</th><th className="px-2 text-right">XP</th><th className="px-2 text-right hidden sm:table-cell">Accuracy</th>
                                    <th className="px-2 text-right hidden sm:table-cell">Reports</th><th className="px-2 text-right hidden sm:table-cell">Streak</th><th className="px-3 text-left hidden md:table-cell">Badges</th>
                                </tr></thead>
                                <tbody>
                                    {board.map(s => {
                                        const me = s.scouterId === session?.scouterId;
                                        return (
                                            <tr key={s.scouterId} data-testid="leaderboard-row" data-scouter={s.name} className={clsx('h-12 border-t border-line/[0.06]', me && 'bg-brand/[0.07]')}>
                                                <td className="px-3 font-display font-bold tabular-nums text-fg-muted">{s.rank}</td>
                                                <td className="px-2"><span className="font-semibold">{displayName(s.name)}</span>{me && <span className="ml-2 text-[11px] font-semibold text-brand">you</span>}<div className="text-xs text-fg-muted">Level {s.level.level} · {s.level.title}{s.accuracy != null && <span className="sm:hidden"> · {s.accuracy}% accurate</span>}</div></td>
                                                <td className="px-2 text-right font-display font-bold tabular-nums">{s.xp}</td>
                                                <td className={clsx('px-2 text-right tabular-nums font-semibold hidden sm:table-cell', s.accuracy != null ? accuracyTone(s.accuracy) : 'text-fg-subtle')} title={accuracyTitle(s)}>{s.accuracy != null ? `${s.accuracy}%` : '–'}</td>
                                                <td className="px-2 text-right tabular-nums hidden sm:table-cell">{s.reports}</td>
                                                <td className="px-2 text-right tabular-nums hidden sm:table-cell">{s.bestStreak}</td>
                                                <td className="px-3 hidden md:table-cell"><span className="flex gap-1">{s.badges.map(b => { const I = BADGE_ICONS[b]; return <I key={b} className="w-4 h-4 text-brand" aria-label={b} />; })}</span></td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </Card>
                    )}
                    {data && (
                        <Card className="p-4 space-y-3">
                            <CardLabel>How to earn XP</CardLabel>
                            <ul className="grid sm:grid-cols-2 gap-x-6 gap-y-1 text-sm text-fg-muted">
                                <li><strong className="text-fg">+{data.rules.xp.report}</strong> every match report</li>
                                <li><strong className="text-fg">+{data.rules.xp.note}</strong> for a useful note</li>
                                <li><strong className="text-fg">+1 to +{data.rules.xp.streakCap}</strong> streak bonus for assigned matches in a row</li>
                                <li><strong className="text-fg">+{data.rules.xp.pit}</strong> every pit report</li>
                                {data.rules.xp.accuracyMax != null && <li><strong className="text-fg">up to +{data.rules.xp.accuracyMax}</strong> per checked match for accuracy</li>}
                                <li>Missing an assigned match resets your streak</li>
                            </ul>
                            {data.rules.xp.accuracyMax != null && (
                                <p className="text-sm text-fg-muted">
                                    <strong className="text-fg">Accuracy</strong> compares what you and the two scouters next to you counted for an alliance with the official score, over all your matches (this is the SPR rating). It counts once {data.rules.xp.accuracyMinChecked} of your matches could be checked: all three robots scouted and the official score in.
                                </p>
                            )}
                            <div className="flex flex-wrap gap-1.5 pt-1">{data.rules.badges.map(b => <BadgeChip key={b.id} {...b} earned={!!data.me?.badges.includes(b.id)} />)}</div>
                        </Card>
                    )}
                </div>
            </PageBody>
        </div>
    );
}
