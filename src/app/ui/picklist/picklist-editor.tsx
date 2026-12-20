'use client';

import { ArrowPathIcon, CommandLineIcon, ExclamationTriangleIcon, PlusIcon, TrashIcon } from '@heroicons/react/24/outline';
import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { gameForYear } from '@/game';
import Table, { type TableHandle } from './table';
import Summarizer from './summarizer';
import ComputedColumnModal from './computed-column-modal';
import { SaveIndicator, type SaveState, ShortcutsDialog, SkeletonBody, Toolbar, useDebounced, useGlobalShortcuts } from './picklist-chrome';
import { PageHeader } from '@/app/ui/primitives/page-header';
import { Button } from '@/app/ui/primitives/button';
import { useToast } from '@/app/ui/primitives/toast';
import { useConfirm } from '@/app/ui/primitives/confirm';
import type { MenuItem } from '@/app/ui/primitives/menu';
import { usePersistentState } from '@/app/ui/primitives/use-media';
import { EventChip } from '@/app/ui/shell/event-chip';
import { useStatMode } from '@/app/ui/analytics/stat-mode';
import { useEventAnalytics } from '@/app/lib/hooks/use-event-analytics';
import { ApiError } from '@/app/lib/client-api';
import { type ComputedColumn, type PicklistRow, isAvailable, isPicked, type PicklistInput, type SavedPicklist, type SortDirection } from '@/app/lib/picklist/types';
import { fieldKey } from '@/app/lib/picklist/fields';
import { mergePicklist } from '@/app/lib/picklist/merge';
import { buildRows, dataColumns, fieldsOf, mergeDisplayEdits, strip, withEventTeams } from '@/app/lib/picklist/rows';
import { createPicklist, deletePicklist, getPicklist, updatePicklist } from '@/app/lib/picklist/picklist-api';

/*
 * One picklist (ThunderPick's editor, moved into ThunderScout). The list stores decisions only: team
 * order, picked / blacklisted, notes and formulas. The numbers are the Teams page's live analytics for
 * the chosen statistic. Saving: autosave 800 ms after an edit with an optimistic version; when a
 * teammate saved in between, their version and ours are merged three ways. Unsaved edits are backed up
 * in this browser until the server has them, and saved at once when the page is hidden.
 */

const AUTOSAVE_DELAY_MS = 800;
const pendingKey = (id: string) => `thunderscout_picklist_pending:${id}`;
type PendingBackup = { baseVersion: number; base: PicklistInput; input: PicklistInput; savedAt: string };
/** How often an open picklist checks for a teammate's changes while visible. */
const SYNC_INTERVAL_MS = 20_000;
const MAX_MERGE_ATTEMPTS = 3;

type PicklistMeta = { id: string; name: string; version: number; eventId: number };
type SaveStatus = 'idle' | 'saving' | 'saved' | 'error' | 'conflict' | 'deleted';

const safeStorage = {
    get(key: string): string | null { try { return localStorage.getItem(key); } catch { return null; } },
    set(key: string, value: string): boolean { try { localStorage.setItem(key, value); return true; } catch { return false; } },
    remove(key: string) { try { localStorage.removeItem(key); } catch { /* ignore */ } },
};

export function PicklistEditor({ id }: { id: string }) {
    const router = useRouter();
    const toast = useToast();
    const confirm = useConfirm();

    // Stored state: decisions only (see lib/picklist/rows.ts).
    const [entries, setEntries] = useState<PicklistRow[]>([]);
    const [computedColumns, setComputedColumns] = useState<ComputedColumn[]>([]);
    const [sortOrder, setSortOrder] = useState('Picklist Order');
    const [sortDirection, setSortDirection] = useState<SortDirection>('asc');
    const [picklist, setPicklist] = useState<PicklistMeta | null>(null);
    const [lastSavedJson, setLastSavedJson] = useState<string | null>(null);
    const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle');
    const [saveError, setSaveError] = useState<string | null>(null);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [isComputedColumnModalOpen, setComputedColumnModalOpen] = useState(false);
    const [editingColumn, setEditingColumn] = useState<ComputedColumn | null>(null);

    // Live numbers for the list's own event, for the statistic chosen here or on Teams.
    const analytics = useEventAnalytics(picklist ? String(picklist.eventId) : null);
    const data = analytics.data;
    const game = useMemo(() => (data ? gameForYear(data.event.year) : null), [data]);
    const [mode, setMode] = useStatMode();
    const [allMetrics, setAllMetrics] = usePersistentState('thunderscout_all_metrics', false);
    const allDataColumns = useMemo(() => (game ? dataColumns(game) : []), [game]);
    const shownDataColumns = useMemo(() => allDataColumns.filter(c => allMetrics || c.byDefault), [allDataColumns, allMetrics]);

    // ============================================ Loading
    // What the server is known to hold, updated synchronously (state updates too late for a save that
    // starts right after another one finishes).
    const versionRef = useRef(0);
    const baseRef = useRef<PicklistInput | null>(null);
    const lastSavedJsonRef = useRef<string | null>(null);
    const markSynced = useCallback((version: number, input: PicklistInput | null, json: string | null) => {
        versionRef.current = version;
        baseRef.current = input;
        lastSavedJsonRef.current = json;
        setLastSavedJson(json);
    }, []);

    const showInput = useCallback((input: PicklistInput) => {
        setEntries(input.data);
        setComputedColumns(input.computedColumns);
        setSortOrder(input.sortOrder);
        setSortDirection(input.sortDirection);
    }, []);

    const applyPicklist = useCallback((p: SavedPicklist) => {
        const input = inputOfSaved(p);
        showInput(input);
        setPicklist({ id: p.id, name: p.name, version: p.version, eventId: p.eventId });
        markSynced(p.version, input, JSON.stringify(input));
        setSaveStatus('idle');
        setSaveError(null);
    }, [markSynced, showInput]);

    const latestRef = useRef<{ picklist: PicklistMeta | null; currentInput: PicklistInput | null; currentJson: string | null }>({ picklist: null, currentInput: null, currentJson: null });

    // Show `input` (already merged) and make it visible to code that reads latestRef before the next render.
    const applyInput = useCallback((input: PicklistInput, meta: PicklistMeta) => {
        showInput(input);
        latestRef.current = { picklist: meta, currentInput: input, currentJson: JSON.stringify(input) };
    }, [showInput]);

    // Edits left over from a visit that ended before they reached the server.
    const restorePending = useCallback((p: SavedPicklist) => {
        const raw = safeStorage.get(pendingKey(p.id));
        if (!raw) return;
        try {
            const backup = JSON.parse(raw) as PendingBackup;
            const server = inputOfSaved(p);
            const restored = canonical(backup.baseVersion === p.version ? backup.input : mergePicklist(backup.base, backup.input, server), p.name);
            if (JSON.stringify(restored) === JSON.stringify(server)) { safeStorage.remove(pendingKey(p.id)); return; }
            applyInput(restored, { id: p.id, name: p.name, version: p.version, eventId: p.eventId });
            toast({ type: 'success', message: 'Restored unsaved changes from your last visit.' });
        } catch {
            safeStorage.remove(pendingKey(p.id));
        }
    }, [applyInput, toast]);

    // Only the newest load may update the table (an older request finishing late must not overwrite edits).
    const loadSeqRef = useRef(0);
    const loadingRef = useRef(false);
    const load = useCallback(async () => {
        const seq = ++loadSeqRef.current;
        loadingRef.current = true;
        try {
            const p = await getPicklist(id);
            if (seq !== loadSeqRef.current) return;
            applyPicklist(p);
            restorePending(p);
            setLoadError(null);
        } catch (e) {
            if (seq === loadSeqRef.current) setLoadError(e instanceof ApiError && e.status === 404 ? 'This picklist does not exist or was deleted.' : e instanceof Error ? e.message : 'Could not load the picklist.');
        } finally {
            if (seq === loadSeqRef.current) loadingRef.current = false;
        }
    }, [id, applyPicklist, restorePending]);
    useEffect(() => { void load(); }, [load]);

    // ============================================ Display rows (decisions + live numbers)
    const displayRows = useMemo(
        () => (data ? buildRows(entries, data, allDataColumns, computedColumns, mode) : []),
        [entries, data, allDataColumns, computedColumns, mode],
    );

    // Teams at the event that the list does not have yet join at the bottom (a new list, or teams added
    // to the event later); blacklist rules that now match keep their effect. Both become saved edits.
    useEffect(() => {
        if (!picklist || !data || !game) return;
        const withTeams = withEventTeams(entries, data, game, mode);
        const next = withTeams === entries ? mergeDisplayEdits(entries, displayRows, computedColumns) : withTeams;
        if (JSON.stringify(next) !== JSON.stringify(entries)) setEntries(next);
    }, [picklist, data, game, entries, displayRows, computedColumns, mode]);

    // ============================================ Autosave
    const currentInput = useMemo(
        () => (picklist ? toInput(picklist.name, entries, sortOrder, sortDirection, computedColumns) : null),
        [picklist, entries, sortOrder, sortDirection, computedColumns],
    );
    const currentJson = useMemo(() => (currentInput ? JSON.stringify(currentInput) : null), [currentInput]);
    const isDirty = !!picklist && saveStatus !== 'deleted' && currentJson !== lastSavedJson;
    latestRef.current = { picklist, currentInput, currentJson };
    const inFlightRef = useRef<Promise<boolean> | null>(null);

    // A teammate saved: put our unsaved edits on top of their version.
    const mergeWithServer = (server: SavedPicklist, meta: PicklistMeta) => {
        const mine = latestRef.current.currentInput;
        const theirs = inputOfSaved(server);
        if (!mine) return;
        const merged = canonical(mergePicklist(baseRef.current ?? theirs, mine, theirs), meta.name);
        markSynced(server.version, theirs, JSON.stringify(theirs));
        setPicklist(prev => (prev && prev.id === meta.id ? { ...prev, version: server.version } : prev));
        applyInput(merged, { ...meta, version: server.version });
        setSaveStatus(prev => (prev === 'conflict' ? 'idle' : prev)); // merged, so autosave can resume
    };

    const doSave = async (force: boolean, keepalive: boolean): Promise<boolean> => {
        const meta = latestRef.current.picklist;
        if (!meta) return false;
        setSaveStatus('saving');
        let merged = false;
        for (let attempt = 0; ; attempt++) {
            const { picklist: current, currentInput: input, currentJson: json } = latestRef.current;
            if (!input || !json || current?.id !== meta.id) return false;
            try {
                const saved = await updatePicklist(meta.id, input, versionRef.current, force, { keepalive });
                markSynced(saved.version, input, json);
                setPicklist(prev => (prev && prev.id === saved.id ? { ...prev, version: saved.version } : prev));
                setSaveStatus('saved');
                setSaveError(null);
                if (merged) toast({ type: 'success', message: "Merged with a teammate's changes." });
                return true;
            } catch (e) {
                if (e instanceof ApiError && e.reason === 'version_conflict') {
                    if (!force && attempt < MAX_MERGE_ATTEMPTS) {
                        try {
                            mergeWithServer(await getPicklist(meta.id), current);
                            merged = true;
                            continue;
                        } catch { /* fall through to the banner */ }
                    }
                    setSaveStatus('conflict');
                } else if (e instanceof ApiError && e.status === 404) {
                    // A teammate deleted this list: stop autosaving (it would retry forever) and offer to keep it.
                    setSaveStatus('deleted');
                    safeStorage.remove(pendingKey(meta.id));
                } else {
                    setSaveStatus('error');
                    setSaveError(e instanceof Error ? e.message : 'Save failed.');
                }
                return false;
            }
        }
    };

    // Save the current list. Waits for a save already in progress, then saves whatever is newest.
    const saveNow = useCallback(async (force = false, keepalive = false): Promise<boolean> => {
        while (inFlightRef.current) await inFlightRef.current;
        const run = doSave(force, keepalive);
        inFlightRef.current = run;
        try { return await run; } finally { inFlightRef.current = null; }
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    useEffect(() => {
        if (!isDirty || saveStatus === 'conflict' || saveStatus === 'saving') return;
        const timer = setTimeout(() => saveNow(), saveStatus === 'error' ? AUTOSAVE_DELAY_MS * 8 : AUTOSAVE_DELAY_MS);
        return () => clearTimeout(timer);
    }, [currentJson, isDirty, saveStatus, saveNow]);

    // Keep unsaved edits in this browser until the server has them.
    const writeBackup = useCallback(() => {
        const { picklist: meta, currentInput: input } = latestRef.current;
        if (!meta || !input || !baseRef.current) return;
        const backup: PendingBackup = { baseVersion: versionRef.current, base: baseRef.current, input, savedAt: new Date().toISOString() };
        safeStorage.set(pendingKey(meta.id), JSON.stringify(backup));
    }, []);
    useEffect(() => {
        if (!picklist) return;
        if (isDirty) writeBackup();
        else if (saveStatus !== 'saving') safeStorage.remove(pendingKey(picklist.id));
    }, [picklist, isDirty, currentJson, saveStatus, writeBackup]);

    // Leaving the page (switching apps, locking the phone, closing the tab): save now instead of waiting
    // for the autosave timer, which may never fire.
    useEffect(() => {
        const flush = () => {
            // Commit a note or order still being typed (inputs commit on blur), then save after React applies it.
            const el = document.activeElement as HTMLElement | null;
            if (el && el !== document.body && typeof el.blur === 'function') el.blur();
            Promise.resolve().then(() => {
                const { picklist: meta, currentJson: json } = latestRef.current;
                if (!meta || json === lastSavedJsonRef.current) return;
                writeBackup();
                void saveNow(false, true);
            });
        };
        const onVisibility = () => { if (document.visibilityState === 'hidden') flush(); };
        document.addEventListener('visibilitychange', onVisibility);
        window.addEventListener('pagehide', flush);
        return () => {
            document.removeEventListener('visibilitychange', onVisibility);
            window.removeEventListener('pagehide', flush);
        };
    }, [saveNow, writeBackup]);

    // Pick up a teammate's changes while the list is open, so a tab left open never saves over an old copy.
    const refreshFromServer = useCallback(async () => {
        const meta = latestRef.current.picklist;
        if (!meta || inFlightRef.current || loadingRef.current || document.visibilityState !== 'visible') return;
        let server: SavedPicklist;
        try { server = await getPicklist(meta.id); } catch { return; }
        const current = latestRef.current.picklist;
        if (current?.id !== meta.id || inFlightRef.current || loadingRef.current) return;
        if (server.version <= versionRef.current) return;
        if (latestRef.current.currentJson === lastSavedJsonRef.current) applyPicklist(server);
        else mergeWithServer(server, current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [applyPicklist]);
    const picklistId = picklist?.id ?? null;
    const refreshAnalytics = analytics.refresh;
    useEffect(() => {
        if (!picklistId) return;
        const timer = setInterval(refreshFromServer, SYNC_INTERVAL_MS);
        const onVisibility = () => {
            if (document.visibilityState !== 'visible') return;
            void refreshFromServer();
            void refreshAnalytics(); // new scouting reports may have come in while away
        };
        document.addEventListener('visibilitychange', onVisibility);
        return () => { clearInterval(timer); document.removeEventListener('visibilitychange', onVisibility); };
    }, [picklistId, refreshFromServer, refreshAnalytics]);

    // Warn before leaving with unsaved changes.
    useEffect(() => {
        if (!isDirty && saveStatus !== 'saving') return;
        const handler = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
        window.addEventListener('beforeunload', handler);
        return () => window.removeEventListener('beforeunload', handler);
    }, [isDirty, saveStatus]);

    const resolveConflict = async (keep: 'mine' | 'theirs') => {
        if (!picklist) return;
        if (keep === 'mine') await saveNow(true);
        else { safeStorage.remove(pendingKey(picklist.id)); await load(); }
    };

    /** The list was deleted by a teammate while open: save what is on screen as a new list. */
    const keepAsNew = async () => {
        const input = latestRef.current.currentInput;
        if (!input) return;
        try {
            const saved = await createPicklist(input);
            toast({ type: 'success', message: `Saved as "${saved.name}".` });
            router.replace(`/picklist/${saved.id}`);
        } catch (e) {
            toast({ type: 'error', message: e instanceof Error ? e.message : 'Could not save the list.' });
        }
    };

    // ============================================ Computed columns
    const handleAddComputedColumn = (column: ComputedColumn) => {
        const oldName = editingColumn?.name;
        const isEditing = !!editingColumn;
        const nameChanged = isEditing && oldName !== column.name;
        const newColumns = isEditing ? computedColumns.map(c => (c.name === oldName ? column : c)) : [...computedColumns, column];
        let next = entries;
        if (nameChanged) {
            const oldKey = fieldKey(oldName!);
            const newKey = fieldKey(column.name);
            next = next.map(row => {
                const { [oldKey]: oldValue, ...rest } = row;
                return (oldValue === undefined ? rest : { ...rest, [newKey]: oldValue }) as PicklistRow;
            });
        }
        setComputedColumns(newColumns);
        setEntries(next);
        setEditingColumn(null);
        if (nameChanged && sortOrder === oldName) setSortOrder(column.name);
        toast({ type: 'success', message: isEditing ? (nameChanged ? `Column renamed from "${oldName}" to "${column.name}".` : `Column "${column.name}" updated.`) : `Column "${column.name}" added.` });
    };

    const handleDeleteComputedColumn = (columnName: string) => {
        const key = fieldKey(columnName);
        setComputedColumns(computedColumns.filter(c => c.name !== columnName));
        setEntries(entries.map(row => { const { [key]: _removed, ...rest } = row; return rest as PicklistRow; }));
        if (sortOrder === columnName) { setSortOrder('Picklist Order'); setSortDirection('asc'); }
        toast({ type: 'success', message: `Deleted column "${columnName}".` });
    };

    const handleEditComputedColumn = (columnName: string) => {
        const column = computedColumns.find(col => col.name === columnName);
        if (column) { setEditingColumn(column); setComputedColumnModalOpen(true); }
    };

    const handleColumnSort = (columnName: string) => {
        if (sortOrder === columnName) setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc');
        else { setSortOrder(columnName); setSortDirection(columnName === 'Picklist Order' ? 'asc' : 'desc'); }
    };

    // Edits from the table come back as display rows; only the decisions are kept.
    const onDataChange = useCallback((rows: PicklistRow[]) => {
        setEntries(prev => mergeDisplayEdits(prev, rows, computedColumns));
    }, [computedColumns]);

    // ============================================ View state (this device only)
    const tableRef = useRef<TableHandle>(null);
    const searchRef = useRef<HTMLInputElement>(null);
    const [query, setQuery] = useState('');
    const [matchCursor, setMatchCursor] = useState(0);
    const [isShortcutsOpen, setShortcutsOpen] = useState(false);
    const [heatmap, setHeatmap] = usePersistentState<boolean>('thunderscout_heatmap', true);
    const [compact, setCompact] = usePersistentState<boolean>('thunderscout_compact', false);
    const [hiddenColumns, setHiddenColumns] = usePersistentState<string[]>(`thunderscout_picklist_hidden_${id}`, []);
    useGlobalShortcuts(searchRef, () => setShortcutsOpen(true));

    const allFields = useMemo(() => fieldsOf(allDataColumns, computedColumns), [allDataColumns, computedColumns]);
    const fields = useMemo(() => fieldsOf(shownDataColumns, computedColumns), [shownDataColumns, computedColumns]);
    const toggleable = useMemo(() => fields.filter(f => f !== 'Picklist Order' && f !== 'Team'), [fields]);
    const visibleFields = useMemo(() => fields.filter(f => !hiddenColumns.includes(f)), [fields, hiddenColumns]);
    const activeCount = useMemo(() => displayRows.filter(isAvailable).length, [displayRows]);
    const pickedCount = useMemo(() => displayRows.filter(isPicked).length, [displayRows]);

    const debouncedQuery = useDebounced(query.trim(), 120);
    const matches = useMemo(() => {
        if (!debouncedQuery) return [] as number[];
        const q = debouncedQuery.replace(/^frc/i, '');
        const starts = (t: number) => (String(t).startsWith(q) ? 0 : 1);
        return displayRows.map(r => r.teamNumber).filter(t => String(t).includes(q)).sort((a, b) => starts(a) - starts(b) || a - b);
    }, [displayRows, debouncedQuery]);
    const matchSet = useMemo(() => new Set(matches), [matches]);

    // Jump to the first match as you type (exact match wins).
    useEffect(() => {
        if (matches.length === 0) return;
        const exact = matches.find(t => String(t) === debouncedQuery);
        tableRef.current?.revealTeam(exact ?? matches[0]);
        setMatchCursor(0);
    }, [matches, debouncedQuery]);

    const cycleMatch = (backwards: boolean) => {
        if (matches.length === 0) return;
        const next = (matchCursor + (backwards ? -1 : 1) + matches.length) % matches.length;
        setMatchCursor(next);
        tableRef.current?.revealTeam(matches[next]);
    };

    const openAddColumn = () => { setEditingColumn(null); setComputedColumnModalOpen(true); };

    const saveState: SaveState = !picklist ? 'none'
        : saveStatus === 'saving' ? 'saving'
        : saveStatus === 'conflict' || saveStatus === 'deleted' ? 'conflict'
        : saveStatus === 'error' ? 'error'
        : isDirty ? 'dirty'
        : saveStatus === 'saved' ? 'saved' : 'idle';

    const remove = async () => {
        if (!picklist) return;
        if (!(await confirm({ title: `Delete "${picklist.name}"?`, message: 'The order, picked and blacklisted teams, notes and formulas of this list are removed for everyone.', confirmLabel: 'Delete list', danger: true }))) return;
        try {
            await deletePicklist(picklist.id);
            safeStorage.remove(pendingKey(picklist.id));
            setSaveStatus('deleted');
            router.push('/picklist');
        } catch (e) {
            toast({ type: 'error', message: e instanceof Error ? e.message : 'Could not delete the list.' });
        }
    };

    const menuItems: MenuItem[] = [
        { label: 'Add column', icon: PlusIcon, onSelect: openAddColumn, disabled: !picklist },
        { label: 'Refresh numbers', icon: ArrowPathIcon, onSelect: () => void analytics.refresh() },
        { label: 'Keyboard shortcuts', icon: CommandLineIcon, onSelect: () => setShortcutsOpen(true), shortcut: '?' },
        { type: 'separator' },
        { label: 'Delete list', icon: TrashIcon, onSelect: remove, danger: true, disabled: !picklist },
    ];

    const ready = !!picklist && !!data && !!game;
    return (
        <div className="flex flex-col h-full">
            <PageHeader title={<span data-testid="picklist-name">{picklist?.name ?? 'Picklist'}</span>} back={{ href: '/picklist', label: 'Picklists' }} suffix="Pick"
                status={picklist ? <span className="flex items-center gap-2"><EventChip event={data?.event} /><SaveIndicator state={saveState} error={saveError} onRetry={() => void saveNow()} /></span> : undefined}
                loading={!picklist && !loadError} busy={analytics.loading && !!data} menuItems={menuItems} />

            {saveStatus === 'conflict' && (
                <div data-testid="conflict-banner" role="alert" className="shrink-0 flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3 px-4 sm:px-5 py-2.5 bg-warn/10 border-b border-warn/30 text-sm">
                    <span className="flex items-center gap-2 flex-1 text-fg"><ExclamationTriangleIcon className="w-4 h-4 shrink-0 text-warn" aria-hidden="true" />A teammate saved this picklist after you opened it.</span>
                    <div className="flex gap-2">
                        <Button size="sm" variant="secondary" onClick={() => resolveConflict('theirs')}>Load their version</Button>
                        <Button size="sm" variant="primary" onClick={() => resolveConflict('mine')}>Overwrite with mine</Button>
                    </div>
                </div>
            )}
            {saveStatus === 'deleted' && (
                <div data-testid="deleted-banner" role="alert" className="shrink-0 flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3 px-4 sm:px-5 py-2.5 bg-warn/10 border-b border-warn/30 text-sm">
                    <span className="flex items-center gap-2 flex-1 text-fg"><ExclamationTriangleIcon className="w-4 h-4 shrink-0 text-warn" aria-hidden="true" />A teammate deleted this picklist. What you see is kept until you leave.</span>
                    <Button size="sm" variant="primary" onClick={keepAsNew}>Save as a new list</Button>
                </div>
            )}

            {loadError ? (
                <div className="p-6"><div role="alert" className="rounded-xl border border-danger/30 bg-danger/[0.07] px-4 py-3 text-sm text-red-400">{loadError}</div></div>
            ) : analytics.error ? (
                <div className="p-6"><div role="alert" className="rounded-xl border border-danger/30 bg-danger/[0.07] px-4 py-3 text-sm text-red-400">Could not load the team numbers: {analytics.error}</div></div>
            ) : !ready ? (
                <SkeletonBody />
            ) : (
                <main className="flex-1 min-h-0 flex flex-col gap-3 px-4 sm:px-5 pt-3 sm:pt-4 pb-3 sm:pb-4 animate-fade-in">
                    <Summarizer game={game} rows={displayRows} aggregates={data.aggregates} mode={mode} onReveal={team => tableRef.current?.revealTeam(team)} />
                    <Toolbar
                        query={query} onQuery={setQuery} onSubmitQuery={cycleMatch} matchCount={matches.length}
                        activeCount={activeCount} pickedCount={pickedCount} blacklistedCount={displayRows.length - activeCount - pickedCount}
                        columns={toggleable} hidden={hiddenColumns}
                        onToggleColumn={c => setHiddenColumns(prev => (prev.includes(c) ? prev.filter(x => x !== c) : [...prev, c]))}
                        onShowAllColumns={() => setHiddenColumns([])}
                        heatmap={heatmap} onHeatmap={setHeatmap} compact={compact} onCompact={setCompact}
                        onAddColumn={openAddColumn} searchRef={searchRef}
                        mode={mode} onMode={setMode} allMetrics={allMetrics} onAllMetrics={setAllMetrics} metricCount={game.metrics.length}
                    />
                    {data.reportCount === 0 && <div className="rounded-xl border border-info/30 bg-info/[0.07] px-4 py-2.5 text-sm">No scouting data yet. Rank, EPA, xP and OPR come from The Blue Alliance, Statbotics and match13.</div>}
                    <div className="flex-1 min-h-0 -mx-4 sm:mx-0 sm:rounded-2xl border-y sm:border border-line/[0.08] bg-surface overflow-hidden">
                        <Table
                            ref={tableRef}
                            key={picklist.id}
                            data={displayRows}
                            fields={fields}
                            visibleFields={visibleFields}
                            dataColumns={allDataColumns}
                            heatmap={heatmap}
                            compact={compact}
                            highlightTeams={matchSet}
                            sortOrder={sortOrder}
                            sortDirection={sortDirection}
                            onDataChange={onDataChange}
                            onColumnSort={handleColumnSort}
                            computedColumns={computedColumns}
                            onDeleteComputedColumn={handleDeleteComputedColumn}
                            onEditComputedColumn={handleEditComputedColumn}
                            onAddColumn={openAddColumn}
                            onOpenTeam={team => router.push(`/teams/${team}`)}
                        />
                    </div>
                </main>
            )}

            {isShortcutsOpen && <ShortcutsDialog onClose={() => setShortcutsOpen(false)} />}
            {isComputedColumnModalOpen && (
                <ComputedColumnModal
                    existingFields={allFields}
                    computedColumns={computedColumns}
                    setModalStatus={status => { setComputedColumnModalOpen(status); if (!status) setEditingColumn(null); }}
                    onAdd={handleAddComputedColumn}
                    editingColumn={editingColumn}
                />
            )}
        </div>
    );
}

/** A saved list as the autosave input, rows in canonical key order (the database reorders JSON keys). */
function inputOfSaved(p: SavedPicklist): PicklistInput {
    return canonical(toInput(p.name, p.data, p.sortOrder || 'Picklist Order', p.sortDirection || 'asc', p.computedColumns ?? []), p.name);
}

function canonical(input: PicklistInput, name: string): PicklistInput {
    return toInput(name, strip(input.data, input.computedColumns), input.sortOrder, input.sortDirection, input.computedColumns);
}

function toInput(name: string, data: PicklistRow[], sortOrder: string, sortDirection: SortDirection, computedColumns: ComputedColumn[]): PicklistInput {
    return { name, data, sortOrder, sortDirection, computedColumns };
}
