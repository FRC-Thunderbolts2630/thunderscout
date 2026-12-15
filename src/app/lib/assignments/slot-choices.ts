import type { Assignment, Match, Station } from '@/app/lib/types';
import { stationShort } from '@/app/lib/types';

/*
 * Who can scout one robot in one match, for the lead's picker on the Assignments page.
 * Pure: everything comes from data the page already has.
 */
export type ChoiceStatus = 'current' | 'break' | 'nearby' | 'in_match' | 'off_today' | 'not_scouting';
export type SlotChoice = { id: number; name: string; status: ChoiceStatus; label: string; total: number; selectable: boolean };

export function slotChoices(input: {
    match: Match; station: Station;
    scouts: { id: number; name: string }[];
    assignments: Pick<Assignment, 'matchId' | 'station' | 'scouterId'>[];
    /** Matches in schedule order (to know who works the matches right before and after). */
    matches: Match[];
    dayOf?: (m: Match) => string | null;
    daysOff?: Record<number, string[]>;
    excluded?: Set<number>;
}): SlotChoice[] {
    const { match, station, scouts, assignments } = input;
    const order = [...input.matches].sort((a, b) => a.ordinal - b.ordinal);
    const pos = order.findIndex(m => m.id === match.id);
    const neighbours = new Set([order[pos - 1]?.id, order[pos + 1]?.id].filter((x): x is number => x !== undefined));
    const total = new Map<number, number>();
    for (const a of assignments) total.set(a.scouterId, (total.get(a.scouterId) ?? 0) + 1);
    const day = input.dayOf?.(match) ?? null;

    const choices = scouts.map((s): SlotChoice => {
        const here = assignments.find(a => a.matchId === match.id && a.scouterId === s.id);
        const t = total.get(s.id) ?? 0;
        if (here && here.station === station) return { id: s.id, name: s.name, status: 'current', label: 'Scouting this robot now', total: t, selectable: false };
        if (here) return { id: s.id, name: s.name, status: 'in_match', label: `Already scouting this match (${stationShort(here.station)})`, total: t, selectable: false };
        if (input.excluded?.has(s.id)) return { id: s.id, name: s.name, status: 'not_scouting', label: 'Not scouting this event', total: t, selectable: false };
        if (day && input.daysOff?.[s.id]?.includes(day)) return { id: s.id, name: s.name, status: 'off_today', label: 'Off that day', total: t, selectable: false };
        const nearby = assignments.some(a => a.scouterId === s.id && neighbours.has(a.matchId));
        return nearby
            ? { id: s.id, name: s.name, status: 'nearby', label: 'Scouting the match before or after', total: t, selectable: true }
            : { id: s.id, name: s.name, status: 'break', label: 'On a break then', total: t, selectable: true };
    });
    const rank: Record<ChoiceStatus, number> = { current: 0, break: 1, nearby: 2, in_match: 3, off_today: 4, not_scouting: 5 };
    return choices.sort((a, b) => rank[a.status] - rank[b.status] || a.total - b.total || a.name.localeCompare(b.name));
}
