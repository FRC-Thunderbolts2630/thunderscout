'use client';

import clsx from 'clsx';

/** Small pill tab switcher (filters, view modes). For form answers use ui/form/segmented. */
export function SegmentedControl<T extends string>({ value, onChange, options, label, className, size = 'md' }: {
    value: T; onChange: (v: T) => void; options: { value: T; label: React.ReactNode; count?: number; title?: string }[]; label: string; className?: string; size?: 'sm' | 'md';
}) {
    return (
        <div role="tablist" aria-label={label} className={clsx('inline-flex items-center gap-1 rounded-xl bg-surface border border-line/[0.08] p-1', className)}>
            {options.map(o => (
                <button key={o.value} type="button" role="tab" aria-selected={value === o.value} title={o.title} onClick={() => onChange(o.value)}
                    className={clsx('focus-ring inline-flex items-center gap-1.5 rounded-lg px-3 font-semibold transition-colors cursor-pointer whitespace-nowrap',
                        size === 'sm' ? 'h-10 sm:h-7 text-xs' : 'h-10 sm:h-8 text-sm',
                        value === o.value ? 'bg-surface-3 text-fg' : 'text-fg-muted hover:text-fg')}>
                    {o.label}
                    {o.count !== undefined && <span className="tabular-nums text-[11px] text-fg-subtle">{o.count}</span>}
                </button>
            ))}
        </div>
    );
}
