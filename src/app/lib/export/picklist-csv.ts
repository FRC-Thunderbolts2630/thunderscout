import 'server-only';
import type { EventSummary } from '@/app/lib/types';
import type { ExportColumn, ExportContext } from '@/game/types';
import { gameForYear } from '@/game';
import { extendedColumns } from '@/game/2026/export';
import { unmappedExternalKeys } from '@/game/external-lookup';
import { eventAnalytics } from '@/app/lib/analytics/event-analytics';
import type { StatMode } from '@/app/lib/analytics/aggregate';

export type ExportOptions = { mode: StatMode; extended: boolean };
export type ExportTable = { headers: string[]; rows: (number | string)[][]; unmapped: string[]; teamCount: number };

/** Build the ThunderPick picklist table for an event. */
export async function buildPicklistTable(event: EventSummary, opts: ExportOptions): Promise<ExportTable> {
    const game = gameForYear(event.year);
    const a = await eventAnalytics(event);
    const aggs = new Map(a.aggregates.map(x => [x.team, x]));
    // extendedColumns is season-specific today; a future season exposes its own via the game config.
    const columns: readonly ExportColumn[] = opts.extended && game.year === 2026 ? [...game.exportColumns, ...extendedColumns] : game.exportColumns;
    const rows = a.teams.map(t => {
        const ctx: ExportContext = { team: t.number, agg: aggs.get(t.number), pit: a.pits[t.number]?.data, ext: a.external[t.number] ?? {}, mode: opts.mode };
        return columns.map(c => c.value(ctx));
    });
    const unmapped = unmappedExternalKeys(game.external, Object.values(a.external));
    return { headers: columns.map(c => c.header), rows, unmapped, teamCount: a.teams.length };
}

const cell = (v: number | string) => { const s = String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
export const toCsv = (t: ExportTable) => [t.headers.map(cell).join(','), ...t.rows.map(r => r.map(cell).join(','))].join('\r\n') + '\r\n';
export const toTsv = (t: ExportTable) => [t.headers.join('\t'), ...t.rows.map(r => r.join('\t'))].join('\n') + '\n';
