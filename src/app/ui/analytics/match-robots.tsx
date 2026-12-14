'use client';

import Link from 'next/link';
import clsx from 'clsx';
import type { Answers, Element, GameConfig, TeamAggregate } from '@/game/types';
import { Card, CardLabel } from '@/app/ui/primitives/card';
import { Tag } from '@/app/ui/primitives/pill';
import { fmtPct } from '@/app/lib/format';
import type { Alliance } from '@/app/lib/types';

export type TeamNote = { matchKey: string; label: string; scouter: string; text: string };

/** Pit answers worth showing before a match, read from the season's pit form (no photos, ratings or free notes). */
function pitFacts(game: GameConfig<any, any>, pit: Answers | undefined): { label: string; value: string }[] {
    if (!pit) return [];
    const out: { label: string; value: string }[] = [];
    const els: Element[] = game.pitForm.sections.flatMap(s => [...s.elements]);
    for (const el of els) {
        const v = pit[el.id];
        if (el.id === 'notes' || el.id === 'issueNotes') continue;
        if (el.type === 'segmented') { const o = el.options.find(x => x.value === v); if (o && v !== 'none') out.push({ label: el.label, value: o.label }); }
        else if (el.type === 'multi' && Array.isArray(v) && v.length) out.push({ label: el.label, value: el.options.filter(o => v.includes(o.value)).map(o => o.label).join(', ') });
        else if (el.type === 'checkbox' && v === true && !/issue/i.test(el.id)) out.push({ label: el.label, value: 'Yes' });
        else if (el.type === 'text' && typeof v === 'string' && v.trim()) out.push({ label: el.label, value: v.trim() });
    }
    return out;
}

/** Reliability metrics this team trips: danger from 20%, warn above 0. */
export function reliabilityFlags(game: GameConfig<any, any>, agg: TeamAggregate | null | undefined) {
    if (!agg) return [];
    return game.metrics
        .filter(m => m.group === 'reliability' && m.agg === 'rate')
        .map(m => ({ key: m.key, label: m.shortLabel ?? m.label, rate: agg.metrics[m.key]?.n ? agg.metrics[m.key].mean : 0 }))
        .filter(f => f.rate > 0)
        .map(f => ({ ...f, tone: (f.rate >= 0.2 ? 'danger' : 'warn') as 'danger' | 'warn' }));
}

export function MatchRobots({ game, teams, sideOf, ourTeam, aggregates, pits, notes, teamNames }: {
    game: GameConfig<any, any>; teams: number[]; sideOf: (t: number) => Alliance; ourTeam: number;
    aggregates: Record<number, TeamAggregate | null>; pits: Record<number, Answers | undefined>;
    notes: Record<number, TeamNote[]>; teamNames: Record<number, string | null>;
}) {
    return (
        <section aria-label="Robots" className="space-y-2">
            <CardLabel>Robots</CardLabel>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {teams.map(t => {
                    const facts = pitFacts(game, pits[t]);
                    const flags = reliabilityFlags(game, aggregates[t]);
                    const side = sideOf(t);
                    return (
                        <Card key={t} className={clsx('p-4 space-y-2.5 border-l-4', side === 'red' ? 'border-l-danger/60' : 'border-l-info/60')} data-testid="robot-card" data-team={t}>
                            <div className="flex items-center gap-2">
                                <Link href={`/teams/${t}`} className="font-display text-lg font-bold tabular-nums hover:underline focus-ring rounded">{t}</Link>
                                <span className="text-xs text-fg-muted truncate">{teamNames[t] ?? ''}</span>
                                {t === ourTeam && <Tag tone="brand">Us</Tag>}
                            </div>
                            {flags.length > 0 && (
                                <div className="flex flex-wrap gap-1">
                                    {flags.map(f => <Tag key={f.key} tone={f.tone}>{f.label} {fmtPct(f.rate)}</Tag>)}
                                </div>
                            )}
                            {facts.length ? (
                                <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
                                    {facts.map(f => <div key={f.label} className="contents"><dt className="text-fg-subtle">{f.label}</dt><dd className="text-fg">{f.value}</dd></div>)}
                                </dl>
                            ) : <p className="text-xs text-fg-subtle">No pit scouting yet.</p>}
                            {(notes[t]?.length ?? 0) > 0 && (
                                <ul className="space-y-1 border-t border-line/[0.06] pt-2 text-xs">
                                    {notes[t].map(n => <li key={n.matchKey + n.scouter}><span className="font-semibold text-fg-muted">{n.label}</span> <span className="text-fg-subtle">{n.scouter}:</span> {n.text}</li>)}
                                </ul>
                            )}
                        </Card>
                    );
                })}
            </div>
        </section>
    );
}
