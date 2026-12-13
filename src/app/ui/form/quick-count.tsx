'use client';

import clsx from 'clsx';
import { MinusIcon } from '@heroicons/react/24/outline';
import { tap } from './haptics';

/**
 * Big running total with +1 / +5 / +10 (and −1). The heart of fast match scouting:
 * every tap is ≥56px tall, emits the delta so the form can push an undo entry.
 */
export function QuickCount({ id, label, value, onChange, steps = [1, 5, 10], min = 0, max = 999, accent = 'brand', hint }: {
    id: string;
    label: string;
    value: number;
    onChange: (next: number, delta: number) => void;
    steps?: readonly number[];
    min?: number;
    max?: number;
    accent?: 'brand' | 'info';
    hint?: string;
}) {
    const bump = (d: number) => {
        const next = Math.max(min, Math.min(max, value + d));
        if (next === value) return;
        tap(d < 0 ? 20 : 10);
        onChange(next, next - value);
    };
    return (
        <div role="group" aria-label={label} data-field={id} className="rounded-2xl border border-line/[0.08] bg-surface p-3 sm:p-4">
            <div className="flex items-start justify-between gap-3">
                <div>
                    <div className="text-[11px] sm:text-xs uppercase tracking-wider font-semibold text-fg-muted">{label}</div>
                    {hint && <div className="text-xs text-fg-subtle mt-0.5">{hint}</div>}
                </div>
                <button type="button" onClick={() => bump(-1)} disabled={value <= min} aria-label={`Remove 1 from ${label}`}
                    className="focus-ring inline-flex items-center justify-center w-11 h-11 rounded-lg bg-surface-3 border border-line/10 text-fg-muted hover:text-fg disabled:opacity-30 cursor-pointer active:scale-[0.97]">
                    <MinusIcon className="w-5 h-5" />
                </button>
            </div>
            <div className="mt-1 flex items-center justify-center">
                <span data-testid="counter-total" data-field={id} aria-live="polite" aria-atomic="true"
                    className={clsx('font-display text-[48px] sm:text-[56px] font-extrabold tabular-nums tracking-tight leading-none', accent === 'info' ? 'text-info' : 'text-fg')}>
                    {value}
                </span>
            </div>
            <div className={clsx('mt-2 grid gap-2', steps.length === 3 ? 'grid-cols-3' : 'grid-cols-2')}>
                {steps.map(s => (
                    <button key={s} type="button" onClick={() => bump(s)} disabled={value >= max} aria-label={`Add ${s} to ${label}`}
                        className={clsx('focus-ring h-16 rounded-xl border font-display font-extrabold text-2xl tabular-nums select-none cursor-pointer transition-[background-color,transform] active:scale-[0.97] disabled:opacity-30',
                            accent === 'info'
                                ? 'bg-info/[0.08] border-info/20 text-info active:bg-info/25'
                                : 'bg-surface-3 border-line/10 text-fg active:bg-brand/25')}>
                        +{s}
                    </button>
                ))}
            </div>
        </div>
    );
}
