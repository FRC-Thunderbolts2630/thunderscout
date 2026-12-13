'use client';

import { useCallback, useEffect, useState } from 'react';
import clsx from 'clsx';
import { PlusIcon, UserGroupIcon, ArchiveBoxIcon, ArrowUturnLeftIcon, LockClosedIcon, CalendarDaysIcon } from '@heroicons/react/24/outline';
import { useBundle } from '@/app/lib/offline/use-bundle';
import { shiftPlan } from '@/app/lib/shift-plan';
import { ShiftTimeline } from '@/app/ui/scout/shift-timeline';
import { displayName } from '@/app/ui/game/game-bits';
import { PageHeader, PageBody } from '@/app/ui/primitives/page-header';
import { Button } from '@/app/ui/primitives/button';
import { Field, TextInput } from '@/app/ui/primitives/field';
import { Switch } from '@/app/ui/primitives/switch';
import { Tag } from '@/app/ui/primitives/pill';
import { Dialog } from '@/app/ui/primitives/dialog';
import { Card } from '@/app/ui/primitives/card';
import { SkeletonRows } from '@/app/ui/primitives/skeleton';
import { useToast } from '@/app/ui/primitives/toast';
import { api, ApiError } from '@/app/lib/client-api';
import type { Scouter } from '@/app/lib/types';
import { fmtRelative } from '@/app/lib/format';

type Row = Scouter & { reportCount: number };

export function ScoutersAdmin() {
    const toast = useToast();
    const [rows, setRows] = useState<Row[] | null>(null);
    const [settings, setSettings] = useState<{ roster_locked?: boolean } | null>(null);
    const [add, setAdd] = useState(false);
    const [showArchived, setShowArchived] = useState(false);
    const [schedule, setSchedule] = useState<Row | null>(null);
    const { bundle } = useBundle();
    const assignedCount = (id: number) => bundle?.assignments.filter(a => a.scouterId === id).length ?? 0;

    const load = useCallback(async () => {
        const [s, st] = await Promise.all([api<{ scouters: Row[] }>('/api/admin/scouters'), api<{ settings: { roster_locked?: boolean } }>('/api/admin/settings')]);
        setRows(s.scouters); setSettings(st.settings);
    }, []);
    useEffect(() => { load().catch(e => toast({ type: 'error', message: e.message })); }, [load, toast]);

    const patch = async (s: Row, body: Partial<{ present: boolean; active: boolean; isAdmin: boolean }>) => {
        setRows(prev => prev?.map(r => (r.id === s.id ? { ...r, ...body } : r)) ?? null);
        try { await api(`/api/admin/scouters/${s.id}`, { method: 'PUT', body }); }
        catch (e) { toast({ type: 'error', message: (e as Error).message }); load(); }
    };

    const setLocked = async (v: boolean) => {
        setSettings(prev => ({ ...prev, roster_locked: v }));
        await api('/api/admin/settings', { method: 'PUT', body: { rosterLocked: v } });
    };

    const visible = (rows ?? []).filter(r => showArchived || r.active).filter(r => !r.name.startsWith('demo-') || showArchived);
    const present = (rows ?? []).filter(r => r.active && r.present).length;

    return (
        <div className="flex flex-col h-full">
            <PageHeader title="Scouters" back={{ href: '/admin', label: 'Admin' }}
                status={rows && <Tag tone="brand">{present} present</Tag>}
                primary={<Button variant="primary" onClick={() => setAdd(true)}><PlusIcon className="w-4 h-4" /> <span className="hidden sm:inline">Add scouter</span><span className="sm:hidden">Add</span></Button>}
                menuItems={[{ label: showArchived ? 'Hide archived' : 'Show archived', icon: ArchiveBoxIcon, onSelect: () => setShowArchived(v => !v) }]}
            />
            <PageBody>
                <div className="max-w-3xl w-full mx-auto space-y-3">
                    <Card className="px-3 py-1">
                        <Switch icon={LockClosedIcon} label="Lock the roster" hint="New names can't sign in" checked={!!settings?.roster_locked} onChange={setLocked} />
                    </Card>
                    {!rows && <SkeletonRows rows={6} height={56} />}
                    {rows && visible.length === 0 && (
                        <Card className="px-6 py-10 text-center border-dashed border-line/15 bg-surface/50">
                            <UserGroupIcon className="mx-auto w-8 h-8 text-brand" />
                            <div className="mt-2 font-semibold">No scouters yet</div>
                            <p className="mt-1 text-sm text-fg-muted">Scouters add themselves on the login screen, or add them here.</p>
                        </Card>
                    )}
                    {rows && visible.length > 0 && (
                        <Card className="overflow-hidden divide-y divide-line/[0.06]" as="section">
                            <div className="hidden sm:grid grid-cols-[1fr_90px_90px_80px_120px_56px] gap-2 px-4 h-10 items-center text-[11px] uppercase tracking-wider font-semibold text-fg-muted">
                                <span>Name</span><span>Present</span><span>Admin</span><span className="text-right">Reports</span><span className="text-right">Last seen</span><span className="text-right">Slots</span>
                            </div>
                            {visible.map(s => (
                                <div key={s.id} data-testid="scouter-row" data-scouter={s.name} className={clsx('grid grid-cols-[1fr_auto] sm:grid-cols-[1fr_90px_90px_80px_120px_56px] gap-2 px-4 py-2 sm:h-12 items-center', !s.active && 'opacity-60')}>
                                    <div className="min-w-0 flex items-center gap-2">
                                        <span className="font-medium truncate">{s.name}</span>
                                        {!s.active && <Tag tone="muted">archived</Tag>}
                                        {s.isAdmin && <Tag tone="brand" className="sm:hidden">admin</Tag>}
                                    </div>
                                    <div className="flex items-center gap-1 sm:contents">
                                        <span className="sm:block"><MiniSwitch label={`${s.name} present`} checked={s.present} onChange={v => patch(s, { present: v })} disabled={!s.active} /></span>
                                        <span className="hidden sm:block"><MiniSwitch label={`${s.name} admin`} checked={s.isAdmin} onChange={v => patch(s, { isAdmin: v })} /></span>
                                        <span className="hidden sm:block text-right tabular-nums text-sm">{s.reportCount}</span>
                                        <span className="hidden sm:flex items-center justify-end gap-1 text-xs text-fg-subtle">
                                            {fmtRelative(s.lastSeenAt)}
                                        </span>
                                        <button type="button" onClick={() => setSchedule(s)} aria-label={`Schedule for ${s.name}`} title="Schedule and breaks"
                                            className="focus-ring inline-flex items-center gap-1 h-8 px-2 rounded-lg text-xs text-fg-muted hover:text-fg hover:bg-surface-3">
                                            <CalendarDaysIcon className="w-4 h-4" aria-hidden="true" /><span className="tabular-nums">{assignedCount(s.id)}</span>
                                        </button>
                                        <Button size="sm" variant="ghost" className="sm:hidden" onClick={() => patch(s, { active: !s.active })} aria-label={s.active ? `Archive ${s.name}` : `Restore ${s.name}`}>
                                            {s.active ? <ArchiveBoxIcon className="w-4 h-4" /> : <ArrowUturnLeftIcon className="w-4 h-4" />}
                                        </Button>
                                    </div>
                                    <div className="hidden sm:flex col-span-6 -mt-1 justify-end">
                                        <button type="button" onClick={() => patch(s, { active: !s.active })} className="focus-ring text-[11px] text-fg-subtle hover:text-fg rounded-md">{s.active ? 'Archive' : 'Restore'}</button>
                                    </div>
                                </div>
                            ))}
                        </Card>
                    )}
                </div>
            </PageBody>
            {schedule && bundle && (() => {
                const plan = shiftPlan(bundle, schedule.id);
                return (
                    <Dialog title={`${displayName(schedule.name)}'s shift`} description={`${plan.upcoming} upcoming match${plan.upcoming === 1 ? '' : 'es'} · ${plan.doneOrMissed} already played`} onClose={() => setSchedule(null)} size="md">
                        <div className="pb-3">{plan.segments.length ? <ShiftTimeline segments={plan.segments} timezone={bundle.event.timezone} readOnly /> : <p className="text-sm text-fg-muted">No upcoming assignments. Generate them on the Assignments page.</p>}</div>
                    </Dialog>
                );
            })()}
            {add && <AddScouterDialog onClose={() => setAdd(false)} onAdded={() => { setAdd(false); load(); }} />}
        </div>
    );
}

function MiniSwitch({ label, checked, onChange, disabled }: { label: string; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
    return (
        <button type="button" role="switch" aria-checked={checked} aria-label={label} disabled={disabled} onClick={() => onChange(!checked)}
            className={clsx('focus-ring relative w-9 h-5 rounded-full transition-colors cursor-pointer disabled:opacity-40', checked ? 'bg-brand' : 'bg-surface-3 border border-line/15')}>
            <span className={clsx('absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform', checked ? 'translate-x-[18px]' : 'translate-x-0.5')} />
        </button>
    );
}

function AddScouterDialog({ onClose, onAdded }: { onClose: () => void; onAdded: () => void }) {
    const [name, setName] = useState('');
    const [isAdmin, setIsAdmin] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const submit = async (e: React.FormEvent) => {
        e.preventDefault(); setBusy(true); setError(null);
        try { await api('/api/admin/scouters', { body: { name, isAdmin } }); onAdded(); }
        catch (err) { setError(err instanceof ApiError ? err.message : 'Could not add'); setBusy(false); }
    };
    return (
        <Dialog title="Add scouter" onClose={onClose} size="sm" footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" type="submit" form="add-scouter" loading={busy} disabled={name.trim().length < 2}>Add</Button></>}>
            <form id="add-scouter" onSubmit={submit} className="space-y-3 pb-2">
                <Field label="Name" htmlFor="scouter-name" error={error}><TextInput id="scouter-name" autoFocus value={name} onChange={e => setName(e.target.value)} maxLength={40} /></Field>
                <label className="flex items-center gap-2.5 text-sm cursor-pointer"><input type="checkbox" className="w-4 h-4 rounded accent-[rgb(var(--c-brand))]" checked={isAdmin} onChange={e => setIsAdmin(e.target.checked)} /> Scouting lead (shown as admin)</label>
            </form>
        </Dialog>
    );
}
