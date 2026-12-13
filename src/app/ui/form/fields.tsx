'use client';

import clsx from 'clsx';
import { useId } from 'react';
import { CheckIcon, MinusIcon, PlusIcon } from '@heroicons/react/24/outline';
import { tap } from './haptics';

/** Big toggle row with a check tile. */
export function CheckboxRow({ id, label, checked, onChange, hint, danger }: { id: string; label: string; checked: boolean; onChange: (v: boolean) => void; hint?: string; danger?: boolean }) {
    return (
        <button type="button" role="checkbox" aria-checked={checked} data-field={id} onClick={() => { tap(); onChange(!checked); }}
            className={clsx('focus-ring w-full flex items-center gap-3 min-h-[56px] px-3 sm:px-4 rounded-2xl border text-left cursor-pointer transition-colors active:scale-[0.99]',
                checked ? (danger ? 'bg-danger/10 border-danger/50' : 'bg-brand/10 border-brand/50') : 'bg-surface border-line/[0.08] hover:border-line/20')}>
            <span className={clsx('flex w-7 h-7 items-center justify-center rounded-md border shrink-0', checked ? (danger ? 'bg-danger border-danger text-on-brand' : 'bg-brand border-brand text-on-brand') : 'border-line/25 bg-surface-3')} aria-hidden="true">
                {checked && <CheckIcon className="w-5 h-5" strokeWidth={3} />}
            </span>
            <span className="flex-1 min-w-0">
                <span className="block text-[15px] font-semibold">{label}</span>
                {hint && <span className="block text-xs text-fg-muted">{hint}</span>}
            </span>
        </button>
    );
}

/** 0–5 (or min–max) rating as a row of buttons. */
export function RatingScale({ id, label, value, onChange, min = 0, max = 5, labels, hint }: {
    id: string; label: string; value: number | undefined; onChange: (v: number) => void; min?: number; max?: number; labels?: readonly string[]; hint?: string;
}) {
    const values = Array.from({ length: max - min + 1 }, (_, i) => min + i);
    return (
        <div role="radiogroup" aria-label={label} data-field={id} className="rounded-2xl border border-line/[0.08] bg-surface p-3 sm:p-4">
            <div className="flex items-baseline justify-between">
                <div className="text-[11px] sm:text-xs uppercase tracking-wider font-semibold text-fg-muted">{label}</div>
                {value !== undefined && labels && <span className="text-xs text-fg-subtle">{labels[value - min]}</span>}
            </div>
            {hint && <div className="text-xs text-fg-subtle mt-0.5">{hint}</div>}
            <div className="mt-2 grid gap-1.5" style={{ gridTemplateColumns: `repeat(${values.length}, minmax(0, 1fr))` }}>
                {values.map(v => (
                    <button key={v} type="button" role="radio" aria-checked={value === v} aria-label={`${label} ${v}${labels?.[v - min] ? ` ${labels[v - min]}` : ''}`} onClick={() => { tap(); onChange(v); }}
                        className={clsx('focus-ring h-12 rounded-xl border font-display font-bold text-lg tabular-nums cursor-pointer transition-colors active:scale-[0.97]',
                            value === v ? 'bg-brand/15 border-brand text-brand' : 'bg-surface-3 border-line/10 text-fg hover:border-line/25')}>
                        {v}
                    </button>
                ))}
            </div>
        </div>
    );
}

/** Numeric stepper for pit fields (weight etc.). */
export function NumberField({ id, label, value, onChange, min = 0, max = 999, step = 1, unit, hint }: {
    id: string; label: string; value: number | undefined; onChange: (v: number | undefined) => void; min?: number; max?: number; step?: number; unit?: string; hint?: string;
}) {
    const inputId = useId();
    const set = (v: number) => onChange(Math.max(min, Math.min(max, v)));
    return (
        <div className="rounded-2xl border border-line/[0.08] bg-surface p-3 sm:p-4" data-field={id}>
            <label htmlFor={inputId} className="text-[11px] sm:text-xs uppercase tracking-wider font-semibold text-fg-muted">{label}</label>
            {hint && <div className="text-xs text-fg-subtle mt-0.5">{hint}</div>}
            <div className="mt-2 flex items-center gap-2">
                <button type="button" aria-label={`Decrease ${label}`} onClick={() => set((value ?? min) - step)} className="focus-ring w-11 h-11 rounded-lg bg-surface-3 border border-line/10 flex items-center justify-center cursor-pointer"><MinusIcon className="w-5 h-5" /></button>
                <div className="relative flex-1">
                    <input id={inputId} type="number" inputMode="decimal" value={value ?? ''} min={min} max={max} step={step}
                        onChange={e => onChange(e.target.value === '' ? undefined : Number(e.target.value))}
                        className="no-spinner w-full h-11 rounded-xl bg-surface-3 border border-line/12 px-3 text-center font-display font-bold text-lg tabular-nums text-fg outline-none focus:border-brand" />
                    {unit && <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-fg-subtle">{unit}</span>}
                </div>
                <button type="button" aria-label={`Increase ${label}`} onClick={() => set((value ?? min) + step)} className="focus-ring w-11 h-11 rounded-lg bg-surface-3 border border-line/10 flex items-center justify-center cursor-pointer"><PlusIcon className="w-5 h-5" /></button>
            </div>
        </div>
    );
}

/** Notes textarea with quick-note chips. */
export function TextField({ id, label, value, onChange, maxLength, rows = 2, quickNotes, hint }: {
    id: string; label: string; value: string; onChange: (v: string) => void; maxLength: number; rows?: number; quickNotes?: readonly string[]; hint?: string;
}) {
    const inputId = useId();
    const add = (q: string) => {
        const next = value ? (value.endsWith(' ') || value.endsWith('.') ? `${value}${q}` : `${value}. ${q}`) : q;
        onChange(next.slice(0, maxLength));
    };
    return (
        <div className="rounded-2xl border border-line/[0.08] bg-surface p-3 sm:p-4" data-field={id}>
            <div className="flex items-baseline justify-between">
                <label htmlFor={inputId} className="text-[11px] sm:text-xs uppercase tracking-wider font-semibold text-fg-muted">{label}</label>
                <span className="text-[11px] tabular-nums text-fg-subtle">{value.length}/{maxLength}</span>
            </div>
            {hint && <div className="text-xs text-fg-subtle mt-0.5">{hint}</div>}
            {quickNotes && quickNotes.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                    {quickNotes.map(q => (
                        <button key={q} type="button" onClick={() => add(q)} className="focus-ring h-8 rounded-full px-3 text-xs font-medium bg-surface-3 border border-line/10 text-fg-muted hover:text-fg hover:border-line/25 cursor-pointer">{q}</button>
                    ))}
                </div>
            )}
            <textarea id={inputId} value={value} onChange={e => onChange(e.target.value.slice(0, maxLength))} rows={rows} maxLength={maxLength}
                className="mt-2 w-full rounded-xl bg-surface-3 border border-line/12 px-3 py-2 text-[16px] sm:text-[15px] text-fg placeholder:text-fg-subtle outline-none focus:border-brand focus:ring-2 focus:ring-brand/25 resize-y" />
        </div>
    );
}
