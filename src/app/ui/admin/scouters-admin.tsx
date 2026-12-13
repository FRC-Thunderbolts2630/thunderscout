'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import clsx from 'clsx';
import { PlusIcon, UserGroupIcon, ArchiveBoxIcon, ArrowUturnLeftIcon, CalendarDaysIcon, KeyIcon } from '@heroicons/react/24/outline';
import { useBundle } from '@/app/lib/offline/use-bundle';
import { shiftPlan } from '@/app/lib/shift-plan';
import { ShiftTimeline } from '@/app/ui/scout/shift-timeline';
import { displayName } from '@/app/ui/game/game-bits';
import { PageHeader, PageBody } from '@/app/ui/primitives/page-header';
import { Button } from '@/app/ui/primitives/button';
import { Field, TextInput } from '@/app/ui/primitives/field';
import { Tag } from '@/app/ui/primitives/pill';
import { Dialog } from '@/app/ui/primitives/dialog';
import { Card } from '@/app/ui/primitives/card';
import { SkeletonRows } from '@/app/ui/primitives/skeleton';
import { SegmentedControl } from '@/app/ui/primitives/segmented-control';
import { useToast } from '@/app/ui/primitives/toast';
import { useConfirm } from '@/app/ui/primitives/confirm';
import { api, ApiError } from '@/app/lib/client-api';
import { useSession } from '@/app/lib/auth/use-session';
import { canManageUser, scoutsMatches } from '@/app/lib/auth/permissions';
import { ROLES, ROLE_LABELS, type EventSummary, type Role, type Scouter } from '@/app/lib/types';

type Row = Scouter & { reportCount: number };
type Availability = { event: EventSummary; days: string[]; matchesPerDay: Record<string, number>; daysOff: Record<number, string[]>; slots: Record<number, Record<string, number>> };

const selectClass = 'focus-ring h-11 sm:h-9 rounded-lg bg-surface border border-line/12 px-2 text-sm text-fg disabled:opacity-50';
const dayLabel = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('en', { weekday: 'short', day: 'numeric', month: 'short' });
const suggestUsername = (name: string) => name.trim().toLowerCase().replace(/\s+/g, '.').replace(/[^a-z0-9._-]/g, '').slice(0, 32);

export function ScoutersAdmin() {
    const toast = useToast();
    const confirm = useConfirm();
    const { session } = useSession();
    const actor: Role = session?.role ?? 'lead';
    const [rows, setRows] = useState<Row[] | null>(null);
    const [avail, setAvail] = useState<Availability | null>(null);
    const [tab, setTab] = useState<'people' | 'days'>('people');
    const [add, setAdd] = useState(false);
    const [showArchived, setShowArchived] = useState(false);
    const [schedule, setSchedule] = useState<Row | null>(null);
    const { bundle, refresh: refreshBundle } = useBundle();

    const loadAvail = useCallback(async () => {
        try { setAvail(await api<Availability>('/api/admin/availability')); } catch { setAvail(null); }
    }, []);
    const load = useCallback(async () => {
        setRows((await api<{ scouters: Row[] }>('/api/admin/scouters')).scouters);
        await loadAvail();
    }, [loadAvail]);
    useEffect(() => { load().catch(e => toast({ type: 'error', message: (e as Error).message })); }, [load, toast]);

    const patch = async (s: Row, body: Partial<{ present: boolean; active: boolean; role: Role }>) => {
        setRows(prev => prev?.map(r => (r.id === s.id ? { ...r, ...body } : r)) ?? null);
        try { await api(`/api/admin/scouters/${s.id}`, { method: 'PUT', body }); loadAvail(); refreshBundle(); }
        catch (e) { toast({ type: 'error', message: (e as Error).message }); load(); }
    };
    const resetPin = async (s: Row) => {
        if (!(await confirm({ title: `Reset ${s.name}'s PIN?`, message: 'The current PIN stops working. They choose a new one the next time they sign in.', confirmLabel: 'Reset PIN' }))) return;
        try { await api(`/api/admin/scouters/${s.id}/reset-pin`, { method: 'POST' }); toast({ type: 'success', message: `${s.name} will choose a new PIN at the next sign-in.` }); load(); }
        catch (e) { toast({ type: 'error', message: (e as Error).message }); }
    };
    const toggleDay = async (s: Row, day: string) => {
        if (!avail) return;
        const cur = new Set(avail.daysOff[s.id] ?? []);
        if (cur.has(day)) cur.delete(day); else cur.add(day);
        setAvail({ ...avail, daysOff: { ...avail.daysOff, [s.id]: [...cur] } });
        try { await api('/api/admin/availability', { method: 'PUT', body: { eventId: avail.event.id, scouterId: s.id, daysOff: [...cur] } }); await loadAvail(); refreshBundle(); }
        catch (e) { toast({ type: 'error', message: (e as Error).message }); loadAvail(); }
    };

    const visible = useMemo(() => (rows ?? []).filter(r => showArchived || r.active).filter(r => !r.name.startsWith('demo-') || showArchived), [rows, showArchived]);
    const present = (rows ?? []).filter(r => r.active && r.present && scoutsMatches(r.role)).length;
    const total = (id: number) => Object.values(avail?.slots[id] ?? {}).reduce((a, b) => a + b, 0);
    const now = Date.now();

    return (
        <div className="flex flex-col h-full">
            <PageHeader title="Users" back={{ href: '/admin', label: 'Manage' }}
                status={rows && <Tag tone="brand">{present} scouter{present === 1 ? '' : 's'} present</Tag>}
                primary={<Button variant="primary" onClick={() => setAdd(true)}><PlusIcon className="w-4 h-4" /> <span className="hidden sm:inline">Add user</span><span className="sm:hidden">Add</span></Button>}
                menuItems={[{ label: showArchived ? 'Hide archived' : 'Show archived', icon: ArchiveBoxIcon, onSelect: () => setShowArchived(v => !v) }]}
            />
            <PageBody>
                <div className="max-w-4xl w-full mx-auto space-y-3">
                    <SegmentedControl label="View" value={tab} onChange={setTab} options={[{ value: 'people', label: 'People' }, { value: 'days', label: 'Event days' }]} />
                    {!rows && <SkeletonRows rows={6} height={56} />}
                    {rows && visible.length === 0 && (
                        <Card className="px-6 py-10 text-center border-dashed border-line/15 bg-surface/50">
                            <UserGroupIcon className="mx-auto w-8 h-8 text-brand" />
                            <div className="mt-2 font-semibold">No users yet</div>
                            <p className="mt-1 text-sm text-fg-muted">Add each scouter here. They choose their own PIN the first time they sign in.</p>
                        </Card>
                    )}
                    {rows && visible.length > 0 && tab === 'people' && (
                        <Card className="overflow-hidden divide-y divide-line/[0.06]" as="section">
                            {visible.map(s => {
                                const editable = canManageUser(actor, s.role) && s.id !== session?.scouterId;
                                const locked = !!s.lockedUntil && new Date(s.lockedUntil).getTime() > now;
                                return (
                                    <div key={s.id} data-testid="scouter-row" data-scouter={s.name} className={clsx('flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2.5', !s.active && 'opacity-60')}>
                                        <div className="min-w-0 flex-1 basis-40">
                                            <div className="flex items-center gap-2 min-w-0">
                                                <span className="font-medium truncate">{s.name}</span>
                                                {s.id === session?.scouterId && <Tag tone="brand">you</Tag>}
                                                {!s.active && <Tag tone="muted">archived</Tag>}
                                                {s.active && s.mustSetPin && <Tag tone="warn">PIN not set</Tag>}
                                                {locked && <Tag tone="danger">locked</Tag>}
                                            </div>
                                            <div className="text-xs text-fg-subtle truncate">@{s.username} · {s.reportCount} report{s.reportCount === 1 ? '' : 's'}</div>
                                        </div>
                                        <select aria-label={`Role of ${s.name}`} value={s.role} disabled={!editable} onChange={e => patch(s, { role: e.target.value as Role })} className={selectClass}>
                                            {ROLES.filter(r => r === s.role || canManageUser(actor, s.role, r)).map(r => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
                                        </select>
                                        <MiniSwitch label={`${s.name} present`} text="Here" checked={s.present} onChange={v => patch(s, { present: v })} disabled={!s.active} />
                                        <div className="flex items-center gap-1">
                                            <button type="button" onClick={() => setSchedule(s)} aria-label={`Schedule for ${s.name}`} title="Schedule and breaks"
                                                className="focus-ring inline-flex items-center gap-1 h-11 sm:h-9 px-2 rounded-lg text-xs text-fg-muted hover:text-fg hover:bg-surface-3">
                                                <CalendarDaysIcon className="w-4 h-4" aria-hidden="true" /><span className="tabular-nums">{total(s.id)}</span>
                                            </button>
                                            <Button size="sm" variant="ghost" onClick={() => resetPin(s)} disabled={!canManageUser(actor, s.role)} aria-label={`Reset PIN of ${s.name}`} title={locked ? 'Reset PIN and unlock' : 'Reset PIN'}>
                                                <KeyIcon className="w-4 h-4" /><span className="hidden sm:inline">Reset PIN</span>
                                            </Button>
                                            <Button size="sm" variant="ghost" onClick={() => patch(s, { active: !s.active })} disabled={!editable} aria-label={s.active ? `Archive ${s.name}` : `Restore ${s.name}`} title={s.active ? 'Archive' : 'Restore'}>
                                                {s.active ? <ArchiveBoxIcon className="w-4 h-4" /> : <ArrowUturnLeftIcon className="w-4 h-4" />}
                                            </Button>
                                        </div>
                                    </div>
                                );
                            })}
                        </Card>
                    )}
                    {rows && tab === 'days' && (
                        !avail ? <Card className="px-6 py-8 text-center text-sm text-fg-muted">Pick an active event first to set who comes on which day.</Card>
                        : avail.days.length === 0 ? <Card className="px-6 py-8 text-center text-sm text-fg-muted">The schedule has no match times yet. Days appear here after the schedule is synced.</Card>
                        : (
                            <>
                                <div className="-mx-4 sm:mx-0 sm:rounded-2xl border-y sm:border border-line/[0.08] bg-surface overflow-x-auto">
                                    <table className="min-w-full text-sm border-separate border-spacing-0" aria-label="Availability by event day">
                                        <thead>
                                            <tr className="h-12 bg-surface-2 text-[11px] uppercase tracking-wider font-semibold text-fg-muted">
                                                <th className="sticky left-0 z-10 bg-surface-2 px-4 text-left">Scouter</th>
                                                {avail.days.map(d => <th key={d} className="px-2 text-center whitespace-nowrap">{dayLabel(d)}<div className="normal-case tracking-normal font-normal text-fg-subtle">{avail.matchesPerDay[d] ?? 0} matches</div></th>)}
                                                <th className="px-4 text-right">Slots</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {visible.filter(s => s.active && scoutsMatches(s.role)).map(s => (
                                                <tr key={s.id} data-testid="availability-row" data-scouter={s.name} className={clsx(!s.present && 'opacity-60')}>
                                                    <td className="sticky left-0 z-10 bg-surface px-4 h-14 border-t border-line/[0.06] font-medium whitespace-nowrap">{s.name}{!s.present && <span className="ml-2 text-xs text-fg-subtle font-normal">not here</span>}</td>
                                                    {avail.days.map(d => {
                                                        const off = (avail.daysOff[s.id] ?? []).includes(d);
                                                        return (
                                                            <td key={d} className="px-1.5 border-t border-line/[0.06] text-center">
                                                                <button type="button" aria-pressed={!off} aria-label={`${s.name} ${dayLabel(d)}`} onClick={() => toggleDay(s, d)}
                                                                    className={clsx('focus-ring h-11 min-w-[5.5rem] rounded-xl px-2 text-xs font-semibold transition-colors cursor-pointer',
                                                                        off ? 'border border-dashed border-line/20 text-fg-subtle hover:border-line/40' : 'bg-brand/10 text-brand border border-brand/30 hover:bg-brand/15')}>
                                                                    {off ? 'Day off' : `Here · ${avail.slots[s.id]?.[d] ?? 0}`}
                                                                </button>
                                                            </td>
                                                        );
                                                    })}
                                                    <td className="px-4 border-t border-line/[0.06] text-right tabular-nums font-semibold">{total(s.id)}</td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                                <p className="text-xs text-fg-subtle">Tap a day to mark a scouter off. Matches are shared again automatically, with equal work and equal breaks. The number is the matches each scouter has that day.</p>
                            </>
                        )
                    )}
                </div>
            </PageBody>
            {schedule && bundle && (() => {
                const plan = shiftPlan(bundle, schedule.id);
                return (
                    <Dialog title={`${displayName(schedule.name)}'s shift`} description={`${plan.upcoming} upcoming match${plan.upcoming === 1 ? '' : 'es'} · ${plan.doneOrMissed} already played`} onClose={() => setSchedule(null)} size="md">
                        <div className="pb-3">{plan.segments.length ? <ShiftTimeline segments={plan.segments} timezone={bundle.event.timezone} readOnly /> : <p className="text-sm text-fg-muted">No upcoming assignments. Mark them present and matches are assigned automatically.</p>}</div>
                    </Dialog>
                );
            })()}
            {add && <AddUserDialog actor={actor} onClose={() => setAdd(false)} onAdded={u => { setAdd(false); toast({ type: 'success', message: `${u.name} added. They sign in as "${u.username}" and choose a PIN.` }); load(); refreshBundle(); }} />}
        </div>
    );
}

function MiniSwitch({ label, text, checked, onChange, disabled }: { label: string; text: string; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
    return (
        <button type="button" role="switch" aria-checked={checked} aria-label={label} disabled={disabled} onClick={() => onChange(!checked)}
            className="focus-ring inline-flex items-center gap-2 h-11 sm:h-9 px-1.5 rounded-lg text-xs text-fg-muted hover:bg-surface-3 cursor-pointer disabled:opacity-40">
            <span className={clsx('relative shrink-0 w-9 h-5 rounded-full transition-colors', checked ? 'bg-brand' : 'bg-surface-3 border border-line/15')} aria-hidden="true">
                <span className={clsx('absolute left-0 top-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform', checked ? 'translate-x-[18px]' : 'translate-x-0.5')} />
            </span>
            {text}
        </button>
    );
}

function AddUserDialog({ actor, onClose, onAdded }: { actor: Role; onClose: () => void; onAdded: (u: Scouter) => void }) {
    const [name, setName] = useState('');
    const [username, setUsername] = useState('');
    const [touched, setTouched] = useState(false);
    const [role, setRole] = useState<Role>('scouter');
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const uname = touched ? username : suggestUsername(name);
    const submit = async (e: React.FormEvent) => {
        e.preventDefault(); setBusy(true); setError(null);
        try { onAdded((await api<{ scouter: Scouter }>('/api/admin/scouters', { body: { name, username: uname, role } })).scouter); }
        catch (err) { setError(err instanceof ApiError ? err.message : 'Could not add'); setBusy(false); }
    };
    return (
        <Dialog title="Add user" description="They choose their own PIN the first time they sign in." onClose={onClose} size="sm"
            footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" type="submit" form="add-user" loading={busy} disabled={name.trim().length < 2 || uname.length < 2}>Add</Button></>}>
            <form id="add-user" onSubmit={submit} className="space-y-3 pb-2">
                <Field label="Name" htmlFor="user-name"><TextInput id="user-name" autoFocus value={name} onChange={e => setName(e.target.value)} maxLength={40} /></Field>
                <Field label="Username" htmlFor="user-username" hint="What they type to sign in. Lowercase letters, numbers, dots." error={error}>
                    <TextInput id="user-username" autoCapitalize="none" autoCorrect="off" spellCheck={false} value={uname} onChange={e => { setTouched(true); setUsername(e.target.value.toLowerCase()); }} maxLength={32} invalid={!!error} />
                </Field>
                <Field label="Role" htmlFor="user-role">
                    <select id="user-role" value={role} onChange={e => setRole(e.target.value as Role)} className={clsx(selectClass, 'w-full sm:h-11')}>
                        {ROLES.filter(r => canManageUser(actor, null, r)).map(r => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
                    </select>
                </Field>
            </form>
        </Dialog>
    );
}
