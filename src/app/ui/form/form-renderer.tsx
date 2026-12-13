'use client';

import type { Element, Section } from '@/game/types';
import { QuickCount } from './quick-count';
import { Segmented, MultiChoice } from './segmented';
import { CheckboxRow, NumberField, RatingScale, TextField } from './fields';
import { PhotoInput } from './photo-input';

export type SetAnswer = (id: string, value: unknown, meta?: { label?: string }) => void;

/** Renders one element from the game's FormDefinition. */
export function FormElement({ el, answers, set, reportId }: { el: Element; answers: Record<string, unknown>; set: SetAnswer; reportId?: string }) {
    if (el.showWhen && !el.showWhen(answers)) return null;
    const v = answers[el.id];
    switch (el.type) {
        case 'counter':
            return <QuickCount id={el.id} label={el.label} value={typeof v === 'number' ? v : 0} steps={el.steps} min={el.min} max={el.max} accent={el.accent} hint={el.hint}
                onChange={(next, delta) => set(el.id, next, { label: `${delta > 0 ? '+' : ''}${delta} ${el.label.toLowerCase()}` })} />;
        case 'checkbox':
            return <CheckboxRow id={el.id} label={el.label} checked={v === true} hint={el.hint} onChange={b => set(el.id, b, { label: `${b ? '' : 'un'}check ${el.label.toLowerCase()}` })} />;
        case 'segmented':
            return <Segmented id={el.id} label={el.label} options={el.options} value={typeof v === 'string' ? v : undefined} columns={el.columns} required={el.required} hint={el.hint}
                onChange={val => set(el.id, val, { label: `${el.label.toLowerCase()}: ${el.options.find(o => o.value === val)?.label ?? val}` })} />;
        case 'multi':
            return <MultiChoice id={el.id} label={el.label} options={el.options} value={Array.isArray(v) ? (v as string[]) : []} columns={el.columns} hint={el.hint} onChange={val => set(el.id, val, { label: el.label.toLowerCase() })} />;
        case 'rating':
            return <RatingScale id={el.id} label={el.label} value={typeof v === 'number' ? v : undefined} min={el.min} max={el.max} labels={el.labels} hint={el.hint} onChange={val => set(el.id, val, { label: `${el.label.toLowerCase()} ${val}` })} />;
        case 'number':
            return <NumberField id={el.id} label={el.label} value={typeof v === 'number' ? v : undefined} min={el.min} max={el.max} step={el.step} unit={el.unit} hint={el.hint} onChange={val => set(el.id, val)} />;
        case 'text':
            return <TextField id={el.id} label={el.label} value={typeof v === 'string' ? v : ''} maxLength={el.maxLength} rows={el.rows} quickNotes={el.quickNotes} hint={el.hint} onChange={val => set(el.id, val)} />;
        case 'photos':
            return reportId ? <PhotoInput id={el.id} label={el.label} reportId={reportId} max={el.max} /> : null;
    }
}

export function FormSection({ section, answers, set, reportId, hideTitle }: { section: Section; answers: Record<string, unknown>; set: SetAnswer; reportId?: string; hideTitle?: boolean }) {
    return (
        <section aria-labelledby={`section-${section.id}`} className="space-y-2.5">
            {!hideTitle && (
                <div className="px-1">
                    <h2 id={`section-${section.id}`} className="font-display text-lg font-bold tracking-tight">{section.title}</h2>
                    {section.description && <p className="text-sm text-fg-muted">{section.description}</p>}
                </div>
            )}
            {hideTitle && <h2 id={`section-${section.id}`} className="sr-only">{section.title}</h2>}
            {section.elements.map(el => <FormElement key={el.id} el={el} answers={answers} set={set} reportId={reportId} />)}
        </section>
    );
}
