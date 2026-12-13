'use client';

import { useMemo } from 'react';
import Link from 'next/link';
import { TruckIcon, ArrowPathIcon } from '@heroicons/react/24/outline';
import { PageHeader, PageBody } from '@/app/ui/primitives/page-header';
import { Button } from '@/app/ui/primitives/button';
import { Card, CardLabel } from '@/app/ui/primitives/card';
import { EmptyState } from '@/app/ui/primitives/empty-state';
import { EventChip } from '@/app/ui/shell/event-chip';
import { NoEvent } from '@/app/ui/shell/no-event';
import { MatchPreview } from '@/app/ui/analytics/match-preview';
import { MatchListRow } from '@/app/ui/scout/match-list-row';
import { ShiftCard } from '@/app/ui/scout/shift-card';
import { StatModeControl, useStatMode } from '@/app/ui/analytics/stat-mode';
import { useBundle } from '@/app/lib/offline/use-bundle';
import { useSession } from '@/app/lib/auth/use-session';
import { useEventAnalytics } from '@/app/lib/hooks/use-event-analytics';
import { pickStat, statModeLabel } from '@/app/lib/analytics/aggregate';
import { gameForYear } from '@/game';
import { shiftPlan } from '@/app/lib/shift-plan';
import { matchesOfTeam, nextMatchOfTeam } from '@/app/lib/schedule';
import { matchLabel } from '@/app/lib/types';
import { fmtNum, fmtTime, fmtUntil } from '@/app/lib/format';

/** Strategy / drive team (and admin) home: our next match first, then the strongest teams and our schedule. */
export function StrategyHome() {
    const { bundle, loading, noEvent, refresh } = useBundle();
    const { session } = useSession();
    const { data } = useEventAnalytics();
    const [mode, setMode] = useStatMode();
    const ourTeam = bundle?.ourTeam ?? session?.ourTeam ?? 2630;
    const next = useMemo(() => (bundle ? nextMatchOfTeam(bundle.matches, ourTeam) : undefined), [bundle, ourTeam]);
    const ours = useMemo(() => (bundle ? matchesOfTeam(bundle.matches, ourTeam) : []), [bundle, ourTeam]);
    const plan = useMemo(() => (bundle && session ? shiftPlan(bundle, session.scouterId) : null), [bundle, session]);
    const when = next?.predictedTime ?? next?.scheduledTime;

    const top = useMemo(() => {
        if (!data) return [];
        const metric = gameForYear(data.event.year).predictionMetric;
        const names = new Map(data.teams.map(t => [t.number, t.nickname]));
        return data.aggregates.filter(a => a.n > 0)
            .map(a => ({ team: a.team, nickname: names.get(a.team) ?? null, n: a.n, value: pickStat(a.metrics[metric], mode) }))
            .filter((t): t is typeof t & { value: number } => t.value !== null)
            .sort((a, b) => b.value - a.value).slice(0, 8);
    }, [data, mode]);

    return (
        <div className="flex flex-col h-full">
            <PageHeader title={next ? `Next: ${matchLabel(next)}${when ? ` · ${fmtTime(when, bundle?.event.timezone)} · ${fmtUntil(when)}` : ''}` : `Team ${ourTeam}`} status={<EventChip event={bundle?.event} />}
                primary={<Button variant="outline" onClick={refresh}><ArrowPathIcon className="w-4 h-4" /><span className="hidden sm:inline">Refresh</span></Button>} />
            <PageBody>
                <div className="max-w-6xl w-full mx-auto space-y-4">
                    {noEvent && <NoEvent />}
                    {bundle && plan && plan.status.kind !== 'none' && plan.status.kind !== 'done' && <ShiftCard plan={plan} timezone={bundle.event.timezone} />}
                    {bundle && !next && !loading && <EmptyState icon={TruckIcon} title={`No upcoming match for ${ourTeam}`} description="All our matches are played, or the schedule is not loaded yet." />}
                    {next && <MatchPreview key={next.key} matchKey={next.key} embedded />}
                    <div className="grid lg:grid-cols-2 gap-4">
                        {top.length > 0 && (
                            <section className="space-y-2">
                                <div className="flex items-center justify-between gap-2"><CardLabel>Strongest teams by scouting</CardLabel><StatModeControl value={mode} onChange={setMode} /></div>
                                <Card className="overflow-hidden divide-y divide-line/[0.06]">
                                    {top.map((t, i) => (
                                        <Link key={t.team} href={`/teams/${t.team}`} className="focus-ring flex items-center gap-3 px-4 h-11 hover:bg-surface-2 transition-colors">
                                            <span className="w-5 text-xs text-fg-subtle tabular-nums">{i + 1}</span>
                                            <span className={t.team === ourTeam ? 'font-bold text-brand tabular-nums' : 'font-semibold tabular-nums'}>{t.team}</span>
                                            <span className="flex-1 min-w-0 truncate text-sm text-fg-muted">{t.nickname ?? ''}</span>
                                            <span className="text-sm font-semibold tabular-nums">{fmtNum(t.value)}</span>
                                            <span className="w-10 text-right text-[11px] text-fg-subtle tabular-nums">n={t.n}</span>
                                        </Link>
                                    ))}
                                </Card>
                                <p className="text-xs text-fg-subtle">Points per match from our reports · {statModeLabel(mode)}. <Link href="/teams" className="underline">All teams</Link></p>
                            </section>
                        )}
                        {bundle && ours.length > 0 && (
                            <section className="space-y-2">
                                <CardLabel>Our schedule</CardLabel>
                                <div className="rounded-2xl border border-line/[0.08] bg-surface overflow-hidden">
                                    {ours.map(m => <MatchListRow key={m.id} match={m} ourTeam={ourTeam} timezone={bundle.event.timezone} href={`/matches/${m.key}`} />)}
                                </div>
                                <p className="text-xs text-fg-subtle">Tap a match for its preview. <Link href="/matches" className="underline">All matches</Link></p>
                            </section>
                        )}
                    </div>
                </div>
            </PageBody>
        </div>
    );
}
