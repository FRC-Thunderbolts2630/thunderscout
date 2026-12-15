'use client';

import { useMemo, useState } from 'react';
import clsx from 'clsx';
import { Dialog } from '@/app/ui/primitives/dialog';
import { TextInput } from '@/app/ui/primitives/field';
import type { SlotChoice } from '@/app/lib/assignments/slot-choices';

/**
 * "Who should scout this robot?" One tap on a name assigns them. People who already scout this match,
 * are off that day or are not scouting this event are shown but cannot be picked.
 */
export function SlotPicker({ title, current, choices, lockedByHand, onPick, onClear, onAuto, onClose }: {
    title: string; current: string | null; choices: SlotChoice[]; lockedByHand: boolean;
    onPick: (id: number) => void; onClear: (() => void) | null; onAuto: (() => void) | null; onClose: () => void;
}) {
    const [query, setQuery] = useState('');
    const shown = useMemo(() => choices.filter(c => c.status !== 'current' && c.name.toLowerCase().includes(query.trim().toLowerCase())), [choices, query]);
    return (
        <Dialog title={title} description={current ? `Now: ${current}${lockedByHand ? ' (set by hand)' : ''}` : 'Nobody scouts this robot yet.'} onClose={onClose} size="sm">
            <div className="pb-2 space-y-3" data-testid="slot-picker">
                <p className="text-sm font-semibold">Who should scout this robot?</p>
                {choices.length > 8 && <TextInput aria-label="Find a scouter" placeholder="Find a scouter…" value={query} onChange={e => setQuery(e.target.value)} />}
                <ul className="space-y-1.5 max-h-[50vh] overflow-y-auto overscroll-contain -mx-1 px-1">
                    {shown.map(c => (
                        <li key={c.id}>
                            <button type="button" disabled={!c.selectable} onClick={() => onPick(c.id)} data-testid="slot-choice" data-scouter={c.name} data-status={c.status}
                                className={clsx('focus-ring w-full min-h-12 rounded-xl border px-3 py-2 flex items-center gap-3 text-left transition-colors',
                                    c.selectable ? 'border-line/10 bg-surface-2 hover:border-brand/40 hover:bg-surface-3 cursor-pointer' : 'border-transparent bg-surface opacity-50 cursor-not-allowed')}>
                                <span className="min-w-0 flex-1">
                                    <span className="block font-medium truncate">{c.name}</span>
                                    <span className={clsx('block text-xs', c.status === 'break' ? 'text-brand' : 'text-fg-muted')}>{c.label}</span>
                                </span>
                                <span className="text-xs text-fg-subtle tabular-nums shrink-0">{c.total} match{c.total === 1 ? '' : 'es'}</span>
                            </button>
                        </li>
                    ))}
                    {shown.length === 0 && <li className="text-sm text-fg-muted py-2">No scouter matches that name.</li>}
                </ul>
                {(onClear || onAuto) && (
                    <div className="flex flex-wrap gap-x-4 gap-y-1 pt-1 border-t border-line/[0.06]">
                        {onAuto && <button type="button" onClick={onAuto} className="focus-ring inline-flex items-center min-h-10 text-sm text-brand font-semibold hover:underline rounded-md">Let the app choose</button>}
                        {onClear && <button type="button" onClick={onClear} className="focus-ring inline-flex items-center min-h-10 text-sm text-fg-muted hover:text-fg hover:underline rounded-md">Leave this robot unscouted</button>}
                    </div>
                )}
            </div>
        </Dialog>
    );
}
