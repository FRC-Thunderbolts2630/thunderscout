import clsx from 'clsx';
import { Sparkline } from './sparkline';

const accents = { brand: 'from-brand/25', info: 'from-info/25', violet: 'from-violet-400/25', warn: 'from-warn/25', danger: 'from-danger/25', none: '' };

/** ThunderPick summary-card tile: label, big number, optional sparkline/delta. */
export function StatTile({ label, value, unit, sub, spark, accent = 'none', onClick, testId, className, lowerIsBetter }: {
    label: React.ReactNode; value: React.ReactNode; unit?: string; sub?: React.ReactNode; spark?: number[]; accent?: keyof typeof accents; onClick?: () => void; testId?: string; className?: string; lowerIsBetter?: boolean;
}) {
    const Tag = onClick ? 'button' : 'div';
    return (
        <Tag type={onClick ? 'button' : undefined} onClick={onClick} data-testid={testId}
            className={clsx('relative overflow-hidden rounded-2xl border border-line/[0.08] bg-surface px-4 py-3.5 text-left', onClick && 'focus-ring cursor-pointer hover:border-brand/40 hover:bg-surface-2 transition-colors', className)}>
            {accent !== 'none' && <div className={clsx('pointer-events-none absolute -top-10 -right-10 h-28 w-28 rounded-full bg-gradient-to-br blur-2xl', accents[accent])} aria-hidden="true" />}
            <div className="relative">
                <div className="text-[11px] sm:text-xs uppercase tracking-wider font-semibold text-fg-muted truncate">{label}</div>
                <div className="mt-1 flex items-end justify-between gap-2">
                    <div className="font-display text-[28px] sm:text-[34px] font-extrabold tabular-nums tracking-tight leading-none">{value}{unit && <span className="text-base text-fg-muted font-semibold ml-0.5">{unit}</span>}</div>
                    {spark && spark.length > 1 && <Sparkline values={spark} lowerIsBetter={lowerIsBetter} />}
                </div>
                {sub && <div className="mt-1 text-xs text-fg-muted truncate">{sub}</div>}
            </div>
        </Tag>
    );
}
