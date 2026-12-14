'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import clsx from 'clsx';
import { PlusIcon, UserGroupIcon, ArchiveBoxIcon, ArrowUturnLeftIcon, KeyIcon, QueueListIcon, PrinterIcon, ClipboardDocumentIcon, TableCellsIcon } from '@heroicons/react/24/outline';
import { PageHeader, PageBody } from '@/app/ui/primitives/page-header';
import { Button } from '@/app/ui/primitives/button';
import { Field, TextInput } from '@/app/ui/primitives/field';
import { Tag } from '@/app/ui/primitives/pill';
import { Dialog } from '@/app/ui/primitives/dialog';
import { Card } from '@/app/ui/primitives/card';
import { SkeletonRows } from '@/app/ui/primitives/skeleton';
import { useToast } from '@/app/ui/primitives/toast';
import { useConfirm } from '@/app/ui/primitives/confirm';
import { api, ApiError } from '@/app/lib/client-api';
import { useSession } from '@/app/lib/auth/use-session';
import { canManageUser } from '@/app/lib/auth/permissions';
import { planUsernames, suggestUsername } from '@/app/lib/usernames';
import { fmtRelative } from '@/app/lib/format';
import { ROLES, ROLE_LABELS, type Role, type Scouter } from '@/app/lib/types';

type Row = Scouter & { reportCount: number };

const selectClass = 'focus-ring h-11 sm:h-9 rounded-lg bg-surface border border-line/12 px-2 text-sm text-fg disabled:opacity-50';

/**
 * Users = accounts: who can sign in, with which role, PIN status. Who scouts which event and on which
 * days is set on the Assignments page.
 */
export function ScoutersAdmin() {
    const toast = useToast();
    const confirm = useConfirm();
    const { session } = useSession();
    const actor: Role = session?.role ?? 'lead';
    const [rows, setRows] = useState<Row[] | null>(null);
    const [dialog, setDialog] = useState<'add' | 'many' | 'sheet' | null>(null);
    const [showArchived, setShowArchived] = useState(false);

    const load = useCallback(async () => { setRows((await api<{ scouters: Row[] }>('/api/admin/scouters')).scouters); }, []);
    useEffect(() => { load().catch(e => toast({ type: 'error', message: (e as Error).message })); }, [load, toast]);

    const patch = async (s: Row, body: Partial<{ active: boolean; role: Role }>) => {
        setRows(prev => prev?.map(r => (r.id === s.id ? { ...r, ...body } : r)) ?? null);
        try { await api(`/api/admin/scouters/${s.id}`, { method: 'PUT', body }); }
        catch (e) { toast({ type: 'error', message: (e as Error).message }); load(); }
    };
    const resetPin = async (s: Row) => {
        if (!(await confirm({ title: `Reset ${s.name}'s PIN?`, message: 'The current PIN stops working. They choose a new one the next time they sign in.', confirmLabel: 'Reset PIN' }))) return;
        try { await api(`/api/admin/scouters/${s.id}/reset-pin`, { method: 'POST' }); toast({ type: 'success', message: `${s.name} will choose a new PIN at the next sign-in.` }); load(); }
        catch (e) { toast({ type: 'error', message: (e as Error).message }); }
    };

    const visible = useMemo(() => (rows ?? []).filter(r => showArchived || r.active).filter(r => !r.name.startsWith('demo-') || showArchived), [rows, showArchived]);
    const active = (rows ?? []).filter(r => r.active && !r.name.startsWith('demo-'));
    const signedIn = active.filter(r => !r.mustSetPin).length;
    const taken = useMemo(() => new Set((rows ?? []).map(r => r.username)), [rows]);
    const existingNames = useMemo(() => new Set((rows ?? []).map(r => r.name.trim().toLowerCase())), [rows]);
    const now = Date.now();

    return (
        <div className="flex flex-col h-full">
            <PageHeader title="Users" back={{ href: '/admin', label: 'Manage' }}
                status={rows && <Tag tone={signedIn === active.length ? 'brand' : 'warn'}>{signedIn} of {active.length} signed in</Tag>}
                primary={<Button variant="primary" onClick={() => setDialog('add')}><PlusIcon className="w-4 h-4" /> <span className="hidden sm:inline">Add user</span><span className="sm:hidden">Add</span></Button>}
                menuItems={[
                    { label: 'Add many…', icon: QueueListIcon, onSelect: () => setDialog('many') },
                    { label: 'Sign-in sheet', icon: PrinterIcon, onSelect: () => setDialog('sheet') },
                    { label: showArchived ? 'Hide archived' : 'Show archived', icon: ArchiveBoxIcon, onSelect: () => setShowArchived(v => !v) },
                ]}
            />
            <PageBody>
                <div className="max-w-4xl w-full mx-auto space-y-3">
                    <Card className="px-4 py-3 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
                        <TableCellsIcon className="w-5 h-5 text-info shrink-0" aria-hidden="true" />
                        <span className="flex-1 min-w-[12rem] text-fg-muted">Who scouts this event, on which days, and their matches: set on the Assignments page.</span>
                        <Link href="/admin/assignments" className="focus-ring inline-flex items-center min-h-10 text-sm font-semibold text-brand hover:underline rounded-md">Open Assignments</Link>
                    </Card>
                    {!rows && <SkeletonRows rows={6} height={56} />}
                    {rows && visible.length === 0 && (
                        <Card className="px-6 py-10 text-center border-dashed border-line/15 bg-surface/50">
                            <UserGroupIcon className="mx-auto w-8 h-8 text-brand" />
                            <div className="mt-2 font-semibold">No users yet</div>
                            <p className="mt-1 text-sm text-fg-muted">Add the team here (Add many takes a pasted list). Each person chooses their own PIN the first time they sign in.</p>
                        </Card>
                    )}
                    {rows && visible.length > 0 && (
                        <Card className="overflow-hidden divide-y divide-line/[0.06]" as="section">
                            {visible.map(s => {
                                const editable = canManageUser(actor, s.role) && s.id !== session?.scouterId;
                                const locked = !!s.lockedUntil && new Date(s.lockedUntil).getTime() > now;
                                return (
                                    <div key={s.id} data-testid="scouter-row" data-scouter={s.name} className={clsx('flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2.5', !s.active && 'opacity-60')}>
                                        <div className="min-w-0 flex-1 basis-48">
                                            <div className="flex items-center gap-2 min-w-0">
                                                <span className="font-medium truncate">{s.name}</span>
                                                {s.id === session?.scouterId && <Tag tone="brand">you</Tag>}
                                                {!s.active && <Tag tone="muted">archived</Tag>}
                                                {s.active && s.mustSetPin && <Tag tone="warn">PIN not set</Tag>}
                                                {locked && <Tag tone="danger">locked</Tag>}
                                            </div>
                                            <div className="text-xs text-fg-subtle truncate">
                                                @{s.username} · {s.mustSetPin ? 'not signed in yet' : `seen ${fmtRelative(s.lastSeenAt)}`} · {s.reportCount} report{s.reportCount === 1 ? '' : 's'}
                                            </div>
                                        </div>
                                        <select aria-label={`Role of ${s.name}`} value={s.role} disabled={!editable} onChange={e => patch(s, { role: e.target.value as Role })} className={selectClass}>
                                            {ROLES.filter(r => r === s.role || canManageUser(actor, s.role, r)).map(r => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
                                        </select>
                                        <div className="flex items-center gap-1">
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
                </div>
            </PageBody>
            {dialog === 'add' && <AddUserDialog actor={actor} taken={taken} onClose={() => setDialog(null)} onAdded={u => { setDialog(null); toast({ type: 'success', message: `${u.name} added. They sign in as "${u.username}" and choose a PIN.` }); load(); }} />}
            {dialog === 'many' && <AddManyDialog actor={actor} taken={taken} existingNames={existingNames} onClose={() => setDialog(null)} onDone={n => { toast({ type: 'success', message: `${n} user${n === 1 ? '' : 's'} added. Share the sign-in sheet with them.` }); load(); }} />}
            {dialog === 'sheet' && <SignInSheet users={active} onClose={() => setDialog(null)} />}
        </div>
    );
}

function RoleSelect({ actor, value, onChange, id }: { actor: Role; value: Role; onChange: (r: Role) => void; id: string }) {
    return (
        <select id={id} value={value} onChange={e => onChange(e.target.value as Role)} className={clsx(selectClass, 'w-full sm:h-11')}>
            {ROLES.filter(r => canManageUser(actor, null, r)).map(r => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
        </select>
    );
}

function AddUserDialog({ actor, taken, onClose, onAdded }: { actor: Role; taken: Set<string>; onClose: () => void; onAdded: (u: Scouter) => void }) {
    const [name, setName] = useState('');
    const [username, setUsername] = useState('');
    const [touched, setTouched] = useState(false);
    const [role, setRole] = useState<Role>('scouter');
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const uname = touched ? username : name.trim() ? suggestUsername(name, taken) : '';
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
                <Field label="Role" htmlFor="user-role"><RoleSelect id="user-role" actor={actor} value={role} onChange={setRole} /></Field>
            </form>
        </Dialog>
    );
}

type BulkResult = { name: string; username: string; status: 'created' | 'name_taken' | 'forbidden' };

/** Paste one name per line; usernames are suggested (unique against existing users and the list). */
function AddManyDialog({ actor, taken, existingNames, onClose, onDone }: { actor: Role; taken: Set<string>; existingNames: Set<string>; onClose: () => void; onDone: (created: number) => void }) {
    const [text, setText] = useState('');
    const [role, setRole] = useState<Role>('scouter');
    const [failed, setFailed] = useState<BulkResult[]>([]);
    const [busy, setBusy] = useState(false);
    // Names must be unique: people who already have an account are shown and skipped.
    const all = useMemo(() => {
        const lines = text.split('\n').map(l => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
        const seen = new Set<string>();
        const fresh = lines.filter(n => { const k = n.toLowerCase(); if (existingNames.has(k) || seen.has(k)) return false; seen.add(k); return true; });
        return { plan: planUsernames(fresh, taken), skipped: lines.filter(n => existingNames.has(n.toLowerCase())) };
    }, [text, taken, existingNames]);
    const plan = all.plan;
    const tooShort = plan.filter(p => p.name.length < 2);
    const submit = async (e: React.FormEvent) => {
        e.preventDefault(); setBusy(true);
        try {
            const r = await api<{ results: BulkResult[]; created: number }>('/api/admin/scouters/bulk', { body: { users: plan.map(p => ({ ...p, role })) } });
            const bad = r.results.filter(x => x.status !== 'created');
            setFailed(bad);
            if (r.created) onDone(r.created);
            if (!bad.length) onClose();
            else setText(bad.map(b => b.name).join('\n'));
        } catch (err) { setFailed([{ name: err instanceof ApiError ? err.message : 'Could not add', username: '', status: 'name_taken' }]); }
        finally { setBusy(false); }
    };
    return (
        <Dialog title="Add many users" description="One name per line. Each person chooses their own PIN at first sign-in." onClose={onClose} size="md"
            footer={<><Button variant="ghost" onClick={onClose}>Close</Button><Button variant="primary" type="submit" form="add-many" loading={busy} disabled={!plan.length || tooShort.length > 0}>Add {plan.length || ''} user{plan.length === 1 ? '' : 's'}</Button></>}>
            <form id="add-many" onSubmit={submit} className="space-y-3 pb-2">
                <Field label="Names" htmlFor="many-names" hint="Paste from the team list or a chat. Blank lines are skipped.">
                    <textarea id="many-names" autoFocus rows={6} value={text} onChange={e => { setText(e.target.value); setFailed([]); }}
                        className="w-full rounded-xl bg-surface border border-line/12 hover:border-line/20 focus:border-brand focus:ring-2 focus:ring-brand/25 outline-none px-3.5 py-2.5 text-[16px] sm:text-[15px] text-fg" />
                </Field>
                <Field label="Role for all" htmlFor="many-role"><RoleSelect id="many-role" actor={actor} value={role} onChange={setRole} /></Field>
                {plan.length > 0 && (
                    <div className="rounded-xl border border-line/[0.08] overflow-hidden" data-testid="many-preview">
                        <table className="w-full text-sm">
                            <thead><tr className="h-9 bg-surface-2 text-[11px] uppercase tracking-wider text-fg-muted"><th scope="col" className="px-3 text-left">Name</th><th scope="col" className="px-3 text-left">Signs in as</th></tr></thead>
                            <tbody>
                                {plan.map(p => (
                                    <tr key={p.username} className="h-10 border-t border-line/[0.06]">
                                        <td className="px-3">{p.name}{p.name.length < 2 && <span className="ml-2 text-xs text-danger">too short</span>}</td>
                                        <td className="px-3 font-mono text-xs text-fg-muted">{p.username}{p.username !== suggestUsername(p.name, new Set()) && <span className="ml-2 font-sans text-warn">name taken, numbered</span>}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
                {all.skipped.length > 0 && <p className="text-xs text-fg-muted" data-testid="many-skipped">Already users, skipped: {all.skipped.join(', ')}</p>}
                {failed.length > 0 && (
                    <div role="alert" className="rounded-xl border border-danger/30 bg-danger/[0.07] px-4 py-2.5 text-sm">
                        Not added: {failed.map(f => `${f.name}${f.status === 'forbidden' ? ' (only an admin can add admins)' : f.status === 'name_taken' && f.username ? ' (username taken)' : ''}`).join(', ')}
                    </div>
                )}
            </form>
        </Dialog>
    );
}

/** Usernames to hand out (never PINs: they are chosen by each person and stored hashed). */
function SignInSheet({ users, onClose }: { users: Row[]; onClose: () => void }) {
    const toast = useToast();
    const url = typeof window !== 'undefined' ? window.location.origin : '';
    const lines = users.map(u => `${u.name}: ${u.username}${u.mustSetPin ? ' (new: choose a PIN at first sign-in)' : ''}`);
    const text = `ThunderScout sign-in\n${url}\nUsername, then your PIN. First time: choose a PIN.\n\n${lines.join('\n')}`;
    const copy = async () => { await navigator.clipboard.writeText(text); toast({ type: 'success', message: 'Sign-in sheet copied. Paste it in the team chat.' }); };
    const print = () => {
        const w = window.open('', '_blank', 'noopener,width=800,height=900');
        if (!w) return;
        const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
        w.document.write(`<!doctype html><title>ThunderScout sign-in</title><style>body{font:14px system-ui,sans-serif;margin:32px;color:#111}h1{font-size:20px;margin:0 0 4px}p{margin:0 0 16px;color:#444}table{border-collapse:collapse;width:100%}th,td{border-bottom:1px solid #ccc;padding:8px;text-align:left}td.u{font-family:ui-monospace,monospace}</style>
<h1>ThunderScout sign-in</h1><p>${esc(url)} · sign in with your username, then your PIN. First time: choose a PIN.</p>
<table><thead><tr><th>Name</th><th>Username</th><th>Role</th></tr></thead><tbody>${users.map(u => `<tr><td>${esc(u.name)}</td><td class="u">${esc(u.username)}</td><td>${esc(ROLE_LABELS[u.role])}</td></tr>`).join('')}</tbody></table>`);
        w.document.close(); w.focus(); w.print();
    };
    return (
        <Dialog title="Sign-in sheet" description="Usernames for the team. PINs are never shown: each person chooses their own." onClose={onClose} size="md"
            footer={<><Button variant="ghost" onClick={onClose}>Close</Button><Button variant="outline" onClick={print}><PrinterIcon className="w-4 h-4" /> Print</Button><Button variant="primary" onClick={copy}><ClipboardDocumentIcon className="w-4 h-4" /> Copy as text</Button></>}>
            <div className="pb-2 space-y-2">
                <p className="text-sm text-fg-muted">{url} · username, then PIN.</p>
                <div className="rounded-xl border border-line/[0.08] overflow-hidden" data-testid="sign-in-sheet">
                    <table className="w-full text-sm">
                        <thead><tr className="h-9 bg-surface-2 text-[11px] uppercase tracking-wider text-fg-muted"><th scope="col" className="px-3 text-left">Name</th><th scope="col" className="px-3 text-left">Username</th><th scope="col" className="px-3 text-left hidden sm:table-cell">Status</th></tr></thead>
                        <tbody>
                            {users.map(u => (
                                <tr key={u.id} className="h-10 border-t border-line/[0.06]">
                                    <td className="px-3">{u.name}</td>
                                    <td className="px-3 font-mono text-xs">{u.username}</td>
                                    <td className="px-3 text-xs text-fg-muted hidden sm:table-cell">{u.mustSetPin ? 'chooses a PIN at first sign-in' : 'signed in'}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>
        </Dialog>
    );
}
