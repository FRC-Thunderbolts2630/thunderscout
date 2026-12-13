'use client';

import clsx from 'clsx';
import { tap } from './haptics';

type Option = { value: string; label: string; hint?: string };

/** Single choice as big buttons (radiogroup). `required` shows a dot until answered. */
export function Segmented({ id, label, options, value, onChange, columns, required, hint, size = 'lg', compact }: {
    id: string;
    label: string;
    options: readonly Option[];
    value: string | undefined;
    onChange: (v: string) => void;
    columns?: number;
    required?: boolean;
    hint?: string;
    size?: 'md' | 'lg';
    /** Inline label row instead of a card. */
    compact?: boolean;
}) {
    const cols = columns ?? (options.length <= 3 ? options.length : 2);
    const unanswered = required && value === undefined;
    return (
        <div role="radiogroup" aria-label={label} aria-required={required || undefined} data-field={id}
            className={clsx(!compact && 'rounded-2xl border bg-surface p-3 sm:p-4', !compact && (unanswered ? 'border-warn/40' : 'border-line/[0.08]'))}>
            <div className="flex items-center gap-2">
                <div className="text-[11px] sm:text-xs uppercase tracking-wider font-semibold text-fg-muted">{label}</div>
                {unanswered && <span className="w-1.5 h-1.5 rounded-full bg-warn" aria-hidden="true" />}
                {unanswered && <span className="text-[11px] text-warn">required</span>}
            </div>
            {hint && <div className="text-xs text-fg-subtle mt-0.5">{hint}</div>}
            <div className="mt-2 grid gap-2" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
                {options.map(o => {
                    const on = value === o.value;
                    return (
                        <button key={o.value} type="button" role="radio" aria-checked={on} onClick={() => { tap(); onChange(o.value); }}
                            className={clsx('focus-ring flex flex-col items-center justify-center rounded-xl border px-2 text-center cursor-pointer transition-colors active:scale-[0.98]',
                                size === 'lg' ? 'min-h-[56px] py-2' : 'min-h-[44px] py-1.5',
                                on ? 'bg-brand/15 border-brand text-brand' : 'bg-surface-3 border-line/10 text-fg hover:border-line/25')}>
                            <span className="text-sm sm:text-[15px] font-semibold leading-tight">{o.label}</span>
                            {o.hint && <span className={clsx('text-[11px] mt-0.5', on ? 'text-brand/80' : 'text-fg-subtle')}>{o.hint}</span>}
                        </button>
                    );
                })}
            </div>
        </div>
    );
}

/** Multiple choice as big buttons. */
export function MultiChoice({ id, label, options, value, onChange, columns, hint }: {
    id: string; label: string; options: readonly Option[]; value: string[]; onChange: (v: string[]) => void; columns?: number; hint?: string;
}) {
    const cols = columns ?? Math.min(3, options.length);
    const toggle = (v: string) => { tap(); onChange(value.includes(v) ? value.filter(x => x !== v) : [...value, v]); };
    return (
        <div role="group" aria-label={label} data-field={id} className="rounded-2xl border border-line/[0.08] bg-surface p-3 sm:p-4">
            <div className="text-[11px] sm:text-xs uppercase tracking-wider font-semibold text-fg-muted">{label}</div>
            {hint && <div className="text-xs text-fg-subtle mt-0.5">{hint}</div>}
            <div className="mt-2 grid gap-2" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
                {options.map(o => {
                    const on = value.includes(o.value);
                    return (
                        <button key={o.value} type="button" role="checkbox" aria-checked={on} onClick={() => toggle(o.value)}
                            className={clsx('focus-ring min-h-[48px] rounded-xl border px-2 text-sm font-semibold cursor-pointer transition-colors active:scale-[0.98]',
                                on ? 'bg-brand/15 border-brand text-brand' : 'bg-surface-3 border-line/10 text-fg hover:border-line/25')}>
                            {o.label}
                        </button>
                    );
                })}
            </div>
        </div>
    );
}
