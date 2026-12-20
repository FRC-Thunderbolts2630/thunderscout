'use client';

import clsx from 'clsx';
import { useEffect, useRef, useState } from 'react';
import {
    ArrowPathIcon, CheckCircleIcon, ExclamationTriangleIcon, PlusIcon, ViewColumnsIcon, QuestionMarkCircleIcon, Bars3BottomLeftIcon, Bars4Icon, FireIcon, TableCellsIcon,
} from '@heroicons/react/24/outline';
import { Button, Kbd } from '@/app/ui/primitives/button';
import { MenuButton } from '@/app/ui/primitives/menu';
import { Dialog } from '@/app/ui/primitives/dialog';
import { SearchInput } from '@/app/ui/primitives/search-input';
import { Switch } from '@/app/ui/primitives/switch';
import { StatModeControl } from '@/app/ui/analytics/stat-mode';
import type { StatMode } from '@/app/lib/analytics/aggregate';

export type SaveState = 'none' | 'saving' | 'dirty' | 'saved' | 'idle' | 'error' | 'conflict';

/* ---------------------------------------------------------------- Save status */

/** Saving… / Unsaved / All changes saved / Not saved + Retry, shown in the page header. */
export function SaveIndicator({ state, error, onRetry }: { state: SaveState; error: string | null; onRetry: () => void }) {
    if (state === 'none' || state === 'conflict') return null;
    const common = 'inline-flex items-center gap-1.5 shrink-0 h-7 rounded-full px-2.5 text-xs font-medium';
    if (state === 'error') {
        return (
            <span className={clsx(common, 'bg-danger/10 text-danger')} data-testid="save-status" role="status">
                <ExclamationTriangleIcon className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="sm:hidden" aria-hidden="true">Not saved</span>
                <span className="sr-only sm:not-sr-only sm:inline-block max-w-[18rem] truncate" title={`${error ?? 'Save failed.'} Your changes are kept on this device and saved when the connection is back.`}>
                    Not saved yet · kept on this device
                </span>
                <button className="focus-ring rounded-md underline font-semibold inline-flex items-center min-h-11 px-1 -my-2" onClick={onRetry}>Retry</button>
            </span>
        );
    }
    const map = {
        saving: { icon: <ArrowPathIcon className="w-3.5 h-3.5 motion-safe:animate-spin" aria-hidden="true" />, text: 'Saving…', short: 'Saving', cls: 'text-fg-muted bg-surface-3/70' },
        dirty: { icon: <span className="w-1.5 h-1.5 rounded-full bg-warn" aria-hidden="true" />, text: 'Unsaved changes…', short: 'Unsaved', cls: 'text-fg-muted bg-surface-3/70' },
        saved: { icon: <CheckCircleIcon className="w-3.5 h-3.5" aria-hidden="true" />, text: 'All changes saved', short: 'Saved', cls: 'text-brand bg-brand/10' },
        idle: { icon: <CheckCircleIcon className="w-3.5 h-3.5" aria-hidden="true" />, text: 'Up to date', short: '', cls: 'text-fg-subtle' },
    }[state];
    return (
        <span className={clsx(common, map.cls, 'transition-colors')} role="status" title={map.text}>
            {map.icon}
            {map.short && <span className="sm:hidden" aria-hidden="true">{map.short}</span>}
            <span data-testid={state === 'idle' ? undefined : 'save-status'} className="sr-only sm:not-sr-only">{map.text}</span>
        </span>
    );
}

/* ---------------------------------------------------------------- Toolbar */

export function Toolbar({
    query,
    onQuery,
    onSubmitQuery,
    matchCount,
    activeCount,
    pickedCount,
    blacklistedCount,
    columns,
    hidden,
    onToggleColumn,
    onShowAllColumns,
    heatmap,
    onHeatmap,
    compact,
    onCompact,
    onAddColumn,
    searchRef,
    mode,
    onMode,
    allMetrics,
    onAllMetrics,
    metricCount,
}: {
    query: string;
    onQuery: (q: string) => void;
    onSubmitQuery: (backwards: boolean) => void;
    matchCount: number;
    activeCount: number;
    pickedCount: number;
    blacklistedCount: number;
    columns: string[];
    hidden: string[];
    onToggleColumn: (name: string) => void;
    onShowAllColumns: () => void;
    heatmap: boolean;
    onHeatmap: (v: boolean) => void;
    compact: boolean;
    onCompact: (v: boolean) => void;
    onAddColumn: () => void;
    searchRef: React.RefObject<HTMLInputElement | null>;
    /** The statistic (Average, Top 80%, Recent 3, Max), shared with the Teams page. */
    mode: StatMode;
    onMode: (m: StatMode) => void;
    allMetrics: boolean;
    onAllMetrics: (v: boolean) => void;
    metricCount: number;
}) {
    const hiddenCount = hidden.length;
    return (
        <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[160px] sm:max-w-xs" onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); onSubmitQuery(e.shiftKey); } }}>
                <SearchInput ref={searchRef} value={query} onChange={onQuery} label="Find team" placeholder="Find team…" inputMode="numeric" shortcut="/" />
                {query && (
                    <span className={clsx('pointer-events-none absolute right-10 top-1/2 -translate-y-1/2 text-xs tabular-nums', matchCount ? 'text-fg-muted' : 'text-warn')} aria-live="polite">
                        {matchCount ? `${matchCount} found` : 'No team'}
                    </span>
                )}
            </div>
            <StatModeControl value={mode} onChange={onMode} />

            <div className="hidden md:flex items-center gap-1.5 text-xs text-fg-muted" aria-label="Team counts">
                <span className="inline-flex items-center gap-1.5 h-7 rounded-full bg-surface px-2.5 border border-line/[0.06]">
                    <span className="w-1.5 h-1.5 rounded-full bg-brand" aria-hidden="true" />
                    <span className="tabular-nums font-semibold text-fg">{activeCount}</span> in picklist
                </span>
                {pickedCount > 0 && (
                    <span className="inline-flex items-center gap-1.5 h-7 rounded-full bg-surface px-2.5 border border-line/[0.06]">
                        <span className="w-1.5 h-1.5 rounded-full bg-violet-400" aria-hidden="true" />
                        <span className="tabular-nums font-semibold text-fg">{pickedCount}</span> picked
                    </span>
                )}
                {blacklistedCount > 0 && (
                    <span className="inline-flex items-center gap-1.5 h-7 rounded-full bg-surface px-2.5 border border-line/[0.06]">
                        <span className="w-1.5 h-1.5 rounded-full bg-danger" aria-hidden="true" />
                        <span className="tabular-nums font-semibold text-fg">{blacklistedCount}</span> blacklisted
                    </span>
                )}
            </div>

            <div className="flex items-center gap-1.5 ml-auto">
                <MenuButton
                    align="end"
                    width={280}
                    label="View options"
                    title="View"
                    renderTrigger={(p) => (
                        <Button size="md" variant="outline" className="px-3" {...p}>
                            <ViewColumnsIcon className="w-4 h-4" />
                            <span className="hidden sm:inline">View</span>
                            {hiddenCount > 0 && <span className="rounded-full bg-info/15 text-info text-[11px] px-1.5 tabular-nums">{hiddenCount} hidden</span>}
                        </Button>
                    )}
                >
                    <div className="px-1.5 pb-1">
                        <Switch icon={FireIcon} label="Heatmap colours" checked={heatmap} onChange={onHeatmap} />
                        <Switch icon={compact ? Bars4Icon : Bars3BottomLeftIcon} label="Compact rows" checked={compact} onChange={onCompact} hint="Desktop" />
                        <Switch icon={TableCellsIcon} label="All metrics" checked={allMetrics} onChange={onAllMetrics} hint={`${metricCount} metrics`} />
                        <div className="my-2 h-px bg-line/[0.08]" />
                        <div className="flex items-center justify-between px-1.5 pb-1">
                            <span className="text-xs font-semibold uppercase tracking-wide text-fg-subtle">Columns</span>
                            {hiddenCount > 0 && (
                                <button type="button" onClick={onShowAllColumns} className="focus-ring rounded-md text-xs font-semibold text-brand hover:underline">Show all</button>
                            )}
                        </div>
                        <div className="max-h-[45vh] overflow-y-auto -mx-0.5 px-0.5">
                            {columns.map(c => (
                                <label key={c} className="flex items-center gap-2.5 h-10 sm:h-8 px-1.5 rounded-lg hover:bg-surface-3 cursor-pointer text-[15px] sm:text-sm text-fg">
                                    <input
                                        type="checkbox"
                                        checked={!hidden.includes(c)}
                                        onChange={() => onToggleColumn(c)}
                                        className="w-4 h-4 rounded accent-[rgb(var(--c-brand))]"
                                    />
                                    <span className="truncate">{c}</span>
                                </label>
                            ))}
                        </div>
                        <p className="px-1.5 pt-2 text-[11px] text-fg-subtle">View settings are saved on this device only.</p>
                    </div>
                </MenuButton>
                <Button size="md" variant="outline" className="px-3" onClick={onAddColumn} title="New computed or notes column">
                    <PlusIcon className="w-4 h-4" />
                    <span className="hidden sm:inline">Column</span>
                    <span className="sr-only sm:hidden">New column</span>
                </Button>
            </div>
        </div>
    );
}

/* ---------------------------------------------------------------- Skeleton */

/** Same geometry as the loaded page, so nothing jumps when data arrives. */
export function SkeletonBody() {
    return (
        <div className="flex-1 min-h-0 flex flex-col gap-3 px-4 sm:px-5 pt-3 sm:pt-4 pb-3">
            <div className="flex sm:grid sm:grid-cols-3 gap-2.5 sm:gap-3 overflow-hidden">
                {[0, 1, 2].map(i => (
                    <div key={i} className="shrink-0 w-[44%] min-w-[150px] sm:w-auto rounded-2xl border border-line/[0.08] bg-surface px-4 py-3.5">
                        <div className="skeleton h-3 w-20" />
                        <div className="skeleton h-8 w-24 mt-2" />
                    </div>
                ))}
            </div>
            <div className="flex items-center gap-2">
                <div className="skeleton h-10 w-full sm:w-72 rounded-xl" />
                <div className="ml-auto skeleton h-10 w-24 rounded-lg hidden sm:block" />
            </div>
            <div className="flex-1 min-h-0 overflow-hidden rounded-2xl border border-line/[0.08] bg-surface">
                <div className="h-14 bg-surface-2 border-b border-line/10" />
                {Array.from({ length: 14 }).map((_, i) => (
                    <div key={i} className="flex items-center gap-4 h-[52px] px-4 border-b border-line/[0.05]" style={{ opacity: 1 - i * 0.06 }}>
                        <div className="skeleton h-4 w-3" />
                        <div className="skeleton h-8 w-12 rounded-lg" />
                        <div className="skeleton h-4 w-14" />
                        <div className="hidden sm:flex flex-1 gap-4 justify-end">
                            {Array.from({ length: 6 }).map((_, j) => <div key={j} className="skeleton h-4 w-16" />)}
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
}

/* ---------------------------------------------------------------- Shortcuts */

const SHORTCUTS: [string[], string][] = [
    [['/'], 'Find a team'],
    [['↑', '↓'], 'Select previous / next team (or J / K)'],
    [['Alt', '↑ ↓'], 'Move selected team up / down'],
    [['Alt', 'Home'], 'Move selected team to the top'],
    [['Alt', 'End'], 'Move selected team to the bottom'],
    [['P'], 'Mark selected team as picked / available'],
    [['B'], 'Blacklist / restore selected team'],
    [['Enter'], 'Edit selected team’s position'],
    [['Space'], 'On a drag handle: pick up, then ↑ ↓ and Space to drop'],
    [['Esc'], 'Clear selection / close'],
    [['?'], 'Show this help'],
];

export function ShortcutsDialog({ onClose }: { onClose: () => void }) {
    return (
        <Dialog title="Keyboard shortcuts" description="Work through the list without touching the mouse." onClose={onClose} size="sm" icon={<QuestionMarkCircleIcon className="w-6 h-6 text-brand" />}>
            <ul className="divide-y divide-line/[0.06] pb-3">
                {SHORTCUTS.map(([keys, label]) => (
                    <li key={label} className="flex items-center justify-between gap-4 py-2.5">
                        <span className="text-sm text-fg-muted">{label}</span>
                        <span className="flex items-center gap-1 shrink-0">{keys.map(k => <Kbd key={k}>{k}</Kbd>)}</span>
                    </li>
                ))}
            </ul>
            <p className="pb-3 text-xs text-fg-subtle">Tip: right-click any row for all team actions. On touch screens, tap the team number; press and hold the grip to drag.</p>
        </Dialog>
    );
}

/** Focus `ref` when "/" is pressed outside an input; call `onHelp` on "?". */
export function useGlobalShortcuts(ref: React.RefObject<HTMLInputElement | null>, onHelp: () => void) {
    const helpRef = useRef(onHelp);
    helpRef.current = onHelp;
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            const t = e.target as HTMLElement | null;
            if (t && (t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName))) return;
            if (document.querySelector('[aria-modal="true"]')) return;
            if (e.key === '/' && !e.ctrlKey && !e.metaKey) { e.preventDefault(); ref.current?.focus(); }
            else if (e.key === '?') { e.preventDefault(); helpRef.current(); }
        };
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }, [ref]);
}

export function useDebounced<T>(value: T, ms: number): T {
    const [v, setV] = useState(value);
    useEffect(() => { const t = setTimeout(() => setV(value), ms); return () => clearTimeout(t); }, [value, ms]);
    return v;
}
