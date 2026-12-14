'use client';

import clsx from 'clsx';
import { useMemo, useState } from 'react';
import { ChevronUpIcon, ChevronDownIcon } from '@heroicons/react/20/solid';
import { heatColor } from './heat';

export type HeatColumn<Row> = {
    key: string;
    label: string;
    /** Accessor; numbers get heat + tabular formatting, strings/nodes render as-is. */
    value: (row: Row) => number | string | null | undefined | React.ReactNode;
    /** Number formatter (default 1 decimal). */
    format?: (v: number) => string;
    lowerIsBetter?: boolean;
    heat?: boolean;
    width?: number;
    align?: 'left' | 'right';
    /** Sort value when different from the displayed value. */
    sortValue?: (row: Row) => number | string | null | undefined;
};

/**
 * Sortable, heat-mapped table with a frozen first column. Ported from
 * ThunderPick's table (sticky header, 52px rows, tabular numbers) without drag and drop.
 */
export function HeatTable<Row>({ columns, rows, rowKey, heatmap = true, compact, onRowClick, highlight, ariaLabel, defaultSort, rowTestId = 'table-row', rowData, emptyText = 'No rows', stickyFirst = true }: {
    columns: HeatColumn<Row>[];
    rows: Row[];
    rowKey: (row: Row) => string | number;
    heatmap?: boolean;
    compact?: boolean;
    onRowClick?: (row: Row) => void;
    highlight?: (row: Row) => boolean;
    ariaLabel: string;
    defaultSort?: { key: string; dir: 'asc' | 'desc' };
    rowTestId?: string;
    rowData?: (row: Row) => Record<string, string | number>;
    emptyText?: string;
    stickyFirst?: boolean;
}) {
    const [sort, setSort] = useState<{ key: string; dir: 'asc' | 'desc' } | null>(defaultSort ?? null);

    const ranges = useMemo(() => {
        const out: Record<string, { min: number; max: number }> = {};
        for (const c of columns) {
            if (c.heat === false) continue;
            let min = Infinity, max = -Infinity;
            for (const r of rows) { const v = c.value(r); if (typeof v === 'number' && Number.isFinite(v)) { min = Math.min(min, v); max = Math.max(max, v); } }
            if (min !== Infinity) out[c.key] = { min, max };
        }
        return out;
    }, [columns, rows]);

    const sorted = useMemo(() => {
        if (!sort) return rows;
        const col = columns.find(c => c.key === sort.key);
        if (!col) return rows;
        const get = col.sortValue ?? col.value;
        return [...rows].sort((a, b) => {
            const va = get(a), vb = get(b);
            const na = typeof va === 'number' ? va : va === null || va === undefined || va === '' ? null : Number(va);
            const nb = typeof vb === 'number' ? vb : vb === null || vb === undefined || vb === '' ? null : Number(vb);
            if (na !== null && nb !== null && !Number.isNaN(na) && !Number.isNaN(nb)) return sort.dir === 'asc' ? na - nb : nb - na;
            const sa = String(va ?? ''), sb = String(vb ?? '');
            return sort.dir === 'asc' ? sa.localeCompare(sb) : sb.localeCompare(sa);
        });
    }, [rows, sort, columns]);

    const toggleSort = (c: HeatColumn<Row>) => setSort(s => (s?.key === c.key ? { key: c.key, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { key: c.key, dir: c.lowerIsBetter ? 'asc' : 'desc' }));
    const rowH = compact ? 40 : 52;

    return (
        <div className="relative -mx-4 sm:mx-0 sm:rounded-2xl border-y sm:border border-line/[0.08] bg-surface overflow-auto overscroll-x-contain max-h-full">
            <table role="table" aria-label={ariaLabel} className="min-w-full border-separate border-spacing-0 text-sm">
                <thead className="sticky top-0 z-20">
                    <tr className="h-14 bg-surface-2">
                        {columns.map((c, i) => {
                            const active = sort?.key === c.key;
                            return (
                                <th key={c.key} scope="col" role="columnheader" aria-sort={active ? (sort!.dir === 'asc' ? 'ascending' : 'descending') : 'none'}
                                    style={{ minWidth: c.width ?? (i === 0 ? 96 : 84) }}
                                    className={clsx('px-2 sm:px-3 text-[11px] sm:text-xs font-semibold uppercase tracking-wider text-fg-muted border-b border-line/10 bg-surface-2 align-middle',
                                        (c.align ?? (i === 0 ? 'left' : 'right')) === 'right' ? 'text-right' : 'text-left',
                                        i === 0 && stickyFirst && 'sticky left-0 z-30 shadow-[1px_0_0_0_rgb(255_255_255/0.06)]')}>
                                    <button type="button" onClick={() => toggleSort(c)} className={clsx('focus-ring inline-flex items-center gap-1 rounded-md px-1 -mx-1 min-h-10 min-w-10 sm:min-h-8 sm:min-w-0 py-1 max-w-full cursor-pointer hover:text-fg', active && 'text-fg', (c.align ?? (i === 0 ? 'left' : 'right')) === 'right' ? 'text-right justify-end' : 'text-left')}>
                                        <span className="whitespace-normal leading-tight line-clamp-2">{c.label}</span>
                                        {active && (sort!.dir === 'asc' ? <ChevronUpIcon className="w-3.5 h-3.5 shrink-0" /> : <ChevronDownIcon className="w-3.5 h-3.5 shrink-0" />)}
                                    </button>
                                </th>
                            );
                        })}
                    </tr>
                </thead>
                <tbody>
                    {sorted.length === 0 && <tr><td colSpan={columns.length} className="px-4 py-8 text-center text-fg-muted">{emptyText}</td></tr>}
                    {sorted.map(row => {
                        const hl = highlight?.(row);
                        return (
                            <tr key={rowKey(row)} data-testid={rowTestId} {...Object.fromEntries(Object.entries(rowData?.(row) ?? {}).map(([k, v]) => [`data-${k}`, v]))}
                                onClick={onRowClick ? () => onRowClick(row) : undefined}
                                className={clsx('group border-b border-line/[0.06]', onRowClick && 'cursor-pointer hover:bg-white/[0.025]', hl && 'bg-brand/[0.06]')} style={{ height: rowH }}>
                                {columns.map((c, i) => {
                                    const v = c.value(row);
                                    const isNum = typeof v === 'number';
                                    const r = ranges[c.key];
                                    const t = isNum && r && r.max > r.min ? (v - r.min) / (r.max - r.min) : isNum && r ? 0.5 : 0;
                                    const bg = heatmap && isNum && c.heat !== false && r ? heatColor(t, false, c.lowerIsBetter) : undefined;
                                    return (
                                        <td key={c.key} data-testid="cell" data-field={c.key} style={{ background: bg }}
                                            className={clsx('px-2 sm:px-3 border-b border-line/[0.06] whitespace-nowrap', (c.align ?? (i === 0 ? 'left' : 'right')) === 'right' ? 'text-right tabular-nums' : 'text-left',
                                                i === 0 && stickyFirst && 'sticky left-0 z-10 bg-surface group-hover:bg-[#121826] shadow-[1px_0_0_0_rgb(255_255_255/0.06)]', i === 0 && hl && 'bg-[#101a14]')}>
                                            {isNum ? (Number.isFinite(v) ? (c.format ? c.format(v) : v.toFixed(1)) : '–') : v === null || v === undefined || v === '' ? <span className="text-fg-subtle">–</span> : v}
                                        </td>
                                    );
                                })}
                            </tr>
                        );
                    })}
                </tbody>
            </table>
        </div>
    );
}
