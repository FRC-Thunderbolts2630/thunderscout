'use client';

import clsx from 'clsx';

export type BarSeries = { key: string; label: string; color: string; values: number[] };

/** Stacked per-match bars (auto / teleop / climb). */
export function BarStrip({ series, labels, height = 120, onBarClick }: { series: BarSeries[]; labels: string[]; height?: number; onBarClick?: (i: number) => void }) {
    const n = labels.length;
    if (n === 0) return null;
    const totals = labels.map((_, i) => series.reduce((a, s) => a + (s.values[i] ?? 0), 0));
    const max = Math.max(1, ...totals);
    return (
        <div>
            <div className="flex items-end gap-1" style={{ height }} role="img" aria-label={`Per-match breakdown, ${n} matches`}>
                {labels.map((l, i) => (
                    // The whole column is the tap target (a short bar is still easy to hit); the bar is drawn inside it.
                    <button key={l} type="button" onClick={onBarClick ? () => onBarClick(i) : undefined} title={`${l}: ${totals[i].toFixed(0)}`} aria-label={`${l}: ${totals[i].toFixed(0)} points`}
                        className={clsx('group flex-1 min-w-[10px] max-w-[40px] h-full flex flex-col justify-end rounded-t-md', onBarClick && 'focus-ring cursor-pointer')}>
                        <span className={clsx('w-full flex flex-col-reverse rounded-t-md overflow-hidden bg-surface-3/40', onBarClick && 'group-hover:brightness-125')} style={{ height: `${(totals[i] / max) * 100}%` }}>
                            {series.map(s => <span key={s.key} style={{ height: `${totals[i] ? ((s.values[i] ?? 0) / totals[i]) * 100 : 0}%`, background: s.color }} className="block w-full" />)}
                        </span>
                    </button>
                ))}
            </div>
            <div className="mt-1 flex gap-1 text-[10px] text-fg-subtle">
                {labels.map(l => <span key={l} className="flex-1 min-w-[10px] max-w-[40px] text-center truncate">{l.replace(/^Q/, '')}</span>)}
            </div>
            <div className="mt-2 flex flex-wrap gap-3 text-[11px] text-fg-muted">
                {series.map(s => <span key={s.key} className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm" style={{ background: s.color }} />{s.label}</span>)}
            </div>
        </div>
    );
}
