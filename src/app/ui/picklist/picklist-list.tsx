'use client';

import clsx from 'clsx';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowPathIcon, ArrowRightIcon, ClockIcon, ListBulletIcon, PlusIcon, TrashIcon, UserGroupIcon } from '@heroicons/react/24/outline';
import { PageHeader, PageBody } from '@/app/ui/primitives/page-header';
import { Button } from '@/app/ui/primitives/button';
import { Dialog } from '@/app/ui/primitives/dialog';
import { Field, TextInput } from '@/app/ui/primitives/field';
import { EmptyState } from '@/app/ui/primitives/empty-state';
import { SearchInput } from '@/app/ui/primitives/search-input';
import { SkeletonRows } from '@/app/ui/primitives/skeleton';
import { useConfirm } from '@/app/ui/primitives/confirm';
import { useToast } from '@/app/ui/primitives/toast';
import { NoEvent } from '@/app/ui/shell/no-event';
import { ApiError } from '@/app/lib/client-api';
import { fmtRelative } from '@/app/lib/format';
import type { PicklistSummary } from '@/app/lib/picklist/types';
import { createPicklist, deletePicklist, listPicklists, type PicklistIndex } from '@/app/lib/picklist/picklist-api';

/**
 * The active event's picklists. A new list starts with every team at the event, best first; the
 * numbers in it always come from the Teams page's live analytics, so there is nothing to import.
 */
export function PicklistList() {
    const router = useRouter();
    const confirm = useConfirm();
    const toast = useToast();
    const [index, setIndex] = useState<PicklistIndex | null>(null);
    const [noEvent, setNoEvent] = useState(false);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [creating, setCreating] = useState(false);
    const [deletingId, setDeletingId] = useState<string | null>(null);
    const [filter, setFilter] = useState('');

    const load = useCallback(async () => {
        try { setIndex(await listPicklists()); setLoadError(null); setNoEvent(false); }
        catch (e) {
            if (e instanceof ApiError && e.reason === 'no_event') setNoEvent(true);
            else setLoadError(e instanceof Error ? e.message : 'Could not load the picklists.');
        }
    }, []);
    useEffect(() => { void load(); }, [load]);

    const remove = async (p: PicklistSummary) => {
        if (!(await confirm({ title: `Delete "${p.name}"?`, message: 'This deletes the picklist for the whole team. This cannot be undone.', confirmLabel: 'Delete list', danger: true }))) return;
        setDeletingId(p.id);
        try {
            await deletePicklist(p.id);
            setIndex(prev => (prev ? { ...prev, picklists: prev.picklists.filter(x => x.id !== p.id) } : prev));
            toast({ type: 'success', message: `Deleted "${p.name}".` });
        } catch (e) {
            toast({ type: 'error', message: e instanceof Error ? e.message : 'Could not delete the list.' });
        } finally {
            setDeletingId(null);
        }
    };

    const all = useMemo(() => index?.picklists ?? [], [index]);
    const q = filter.trim().toLowerCase();
    const shown = q ? all.filter(p => p.name.toLowerCase().includes(q)) : all;

    return (
        <div className="flex flex-col h-full">
            <PageHeader title="Picklists" back={{ href: '/', label: 'Home' }} suffix="Pick"
                status={index ? <span className="text-xs text-fg-muted truncate">{index.event.name}</span> : undefined}
                primary={index ? <Button variant="primary" onClick={() => setCreating(true)}><PlusIcon className="w-4 h-4" /><span className="hidden sm:inline">New picklist</span><span className="sm:hidden">New</span></Button> : undefined}
                menuItems={[{ label: 'Refresh', icon: ArrowPathIcon, onSelect: () => void load() }]} />
            <PageBody>
                <div className="max-w-3xl w-full mx-auto space-y-3">
                    {noEvent && <NoEvent />}
                    {loadError && <div role="alert" className="rounded-xl border border-danger/30 bg-danger/[0.07] px-4 py-3 text-sm text-red-400">{loadError}</div>}
                    {!index && !noEvent && !loadError && <SkeletonRows rows={4} />}
                    {index && all.length === 0 && (
                        <EmptyState icon={ListBulletIcon} title="No picklists yet"
                            description="Start one: every team at the event is listed best first, with the same numbers as the Teams page. Drag to rank, mark picks, add formulas and notes."
                            actions={<Button variant="primary" onClick={() => setCreating(true)}><PlusIcon className="w-4 h-4" /> New picklist</Button>} />
                    )}
                    {all.length > 5 && <SearchInput value={filter} onChange={setFilter} label="Search picklists" placeholder="Search picklists…" className="sm:max-w-xs" />}
                    {shown.length > 0 && (
                        <ul className="space-y-2.5">
                            {shown.map(p => (
                                <li key={p.id} data-testid="picklist-item" data-picklist-name={p.name}
                                    className={clsx('group flex items-stretch rounded-2xl border border-line/[0.08] bg-surface hover:border-brand/40 hover:bg-surface-2 transition-colors', deletingId === p.id && 'opacity-50')}>
                                    <button onClick={() => router.push(`/picklist/${p.id}`)} aria-label={`Open picklist ${p.name}`}
                                        className="focus-ring flex-1 min-w-0 flex items-center gap-4 text-left p-4 rounded-2xl cursor-pointer">
                                        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand/10 font-display text-lg font-bold text-brand" aria-hidden="true">
                                            {p.name.replace(/[^\p{L}\p{N}]/gu, '').charAt(0).toUpperCase() || '#'}
                                        </span>
                                        <span className="flex-1 min-w-0">
                                            <span className="block truncate font-semibold text-[15px] sm:text-base text-fg">{p.name}</span>
                                            <span className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-fg-muted">
                                                <span className="inline-flex items-center gap-1"><UserGroupIcon className="w-3.5 h-3.5" aria-hidden="true" />{p.teamCount ? `${p.teamCount} teams` : 'New: teams are added when opened'}</span>
                                                <span className="inline-flex items-center gap-1"><ClockIcon className="w-3.5 h-3.5" aria-hidden="true" />{fmtRelative(p.updatedAt)}{p.updatedByName ? ` · ${p.updatedByName}` : ''}</span>
                                            </span>
                                        </span>
                                        <ArrowRightIcon className="w-5 h-5 shrink-0 text-fg-subtle group-hover:text-brand" aria-hidden="true" />
                                    </button>
                                    <button onClick={() => remove(p)} disabled={deletingId === p.id} aria-label={`Delete picklist ${p.name}`} title="Delete picklist"
                                        className="focus-ring my-2 mr-2 flex w-11 items-center justify-center rounded-xl text-fg-subtle hover:text-danger hover:bg-danger/10 md:opacity-0 md:group-hover:opacity-100 focus:opacity-100 disabled:opacity-50 cursor-pointer">
                                        <TrashIcon className="w-5 h-5" />
                                    </button>
                                </li>
                            ))}
                        </ul>
                    )}
                    {q && shown.length === 0 && all.length > 0 && <p className="text-sm text-fg-muted text-center py-6">No picklists match “{filter}”.</p>}
                </div>
            </PageBody>
            {creating && <CreateDialog existing={all.map(p => p.name)} onClose={() => setCreating(false)} onCreated={id => router.push(`/picklist/${id}`)} />}
        </div>
    );
}

function CreateDialog({ existing, onClose, onCreated }: { existing: string[]; onClose: () => void; onCreated: (id: string) => void }) {
    const [name, setName] = useState(existing.length ? `Picklist ${existing.length + 1}` : 'Picklist');
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        const n = name.trim();
        if (!n) { setError('Give the list a name.'); return; }
        setBusy(true);
        try {
            // Teams are filled in by the editor on first open, ordered by the current statistic.
            const saved = await createPicklist({ name: n, data: [], sortOrder: 'Picklist Order', sortDirection: 'asc', computedColumns: [] });
            onCreated(saved.id);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Could not create the list.');
            setBusy(false);
        }
    };
    return (
        <Dialog title="New picklist" description="Every team at the event is added, best first." size="sm" onClose={onClose}
            footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" type="submit" form="new-picklist" loading={busy}>Create</Button></>}>
            <form id="new-picklist" onSubmit={submit} className="pb-3">
                <Field label="Name" htmlFor="picklist-name" error={error ?? undefined}>
                    <TextInput id="picklist-name" autoFocus value={name} maxLength={200} onChange={e => { setName(e.target.value); setError(null); }} onFocus={e => e.currentTarget.select()} />
                </Field>
            </form>
        </Dialog>
    );
}
