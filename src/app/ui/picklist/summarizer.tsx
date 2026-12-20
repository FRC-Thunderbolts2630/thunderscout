'use client';

import { ArrowUpIcon, BoltIcon, RocketLaunchIcon, ShieldCheckIcon, TrophyIcon } from '@heroicons/react/24/outline';
import type { GameConfig, TeamAggregate } from '@/game/types';
import { pickStat, type StatMode } from '@/app/lib/analytics/aggregate';
import { fmtNum } from '@/app/lib/format';
import { StatTile } from '@/app/ui/analytics/stat-tile';
import { isAvailable, type PicklistRow } from '@/app/lib/picklist/types';

const ICONS = { trophy: TrophyIcon, bolt: BoltIcon, rocket: RocketLaunchIcon, shield: ShieldCheckIcon, 'arrow-up': ArrowUpIcon };

/**
 * "Who's best" cards from the season's summary cards (same as the Teams page), counted over the teams
 * still available in this list, for the chosen statistic. They never depend on the picklist order;
 * exact ties go to the lower team number. Clicking a card jumps to that team in the table.
 */
export default function Summarizer({ game, rows, aggregates, mode, onReveal }: {
    game: GameConfig; rows: PicklistRow[]; aggregates: TeamAggregate[]; mode: StatMode; onReveal: (team: number) => void;
}) {
    const aggs = new Map(aggregates.map(a => [a.team, a]));
    const available = rows.filter(isAvailable).map(r => r.teamNumber).filter(t => (aggs.get(t)?.n ?? 0) > 0).sort((a, b) => a - b);
    return (
        <div className="flex sm:grid sm:grid-cols-4 gap-2.5 sm:gap-3 overflow-x-auto snap-x snap-mandatory no-scrollbar -mx-4 px-4 sm:mx-0 sm:px-0" data-testid="picklist-cards">
            {game.summaryCards.map(card => {
                const v = (t: number) => pickStat(aggs.get(t)?.metrics[card.metric], mode);
                let best: number | null = null;
                for (const t of available) {
                    const x = v(t);
                    if (x === null) continue;
                    const b = best === null ? null : v(best);
                    if (b === null || (card.pick === 'max' ? x > b : x < b)) best = t;
                }
                const Icon = ICONS[card.icon];
                const metric = game.metrics.find(m => m.key === card.metric);
                return (
                    <StatTile key={card.key} testId={`card-${card.key}`} accent={card.accent} className="shrink-0 w-[44%] min-w-[150px] sm:w-auto snap-start"
                        label={<span className="inline-flex items-center gap-1.5"><Icon className="w-3.5 h-3.5" aria-hidden="true" />{card.label}</span>}
                        value={best ?? '–'}
                        sub={best !== null ? `${metric?.shortLabel ?? metric?.label ?? card.metric} ${fmtNum(v(best))}` : 'No scouting data yet'}
                        onClick={best !== null ? () => onReveal(best!) : undefined} />
                );
            })}
        </div>
    );
}
