'use client';

import { useCallback, useEffect, useState } from 'react';
import clsx from 'clsx';
import { ArrowPathIcon, CalendarDaysIcon, CheckCircleIcon, ExclamationTriangleIcon, PlusIcon, TrashIcon, BeakerIcon, ClockIcon, TableCellsIcon, SparklesIcon, QuestionMarkCircleIcon } from '@heroicons/react/24/outline';
import { PageHeader, PageBody } from '@/app/ui/primitives/page-header';
import { Card, CardLabel } from '@/app/ui/primitives/card';
import { Button, IconButton } from '@/app/ui/primitives/button';
import { Field, TextInput } from '@/app/ui/primitives/field';
import { Pill, Tag } from '@/app/ui/primitives/pill';
import { Dialog } from '@/app/ui/primitives/dialog';
import { useToast } from '@/app/ui/primitives/toast';
import { useConfirm } from '@/app/ui/primitives/confirm';
import { SkeletonRows } from '@/app/ui/primitives/skeleton';
import { api, ApiError } from '@/app/lib/client-api';
import type { EventSummary } from '@/app/lib/types';
import { fmtDate, fmtRelative } from '@/app/lib/format';

type EventsResponse = { events: EventSummary[]; activeEventId: number | null; tbaConfigured: boolean };
type SyncResult = { part: string; status: 'ok' | 'error' | 'skipped'; rows?: number; message?: string };
type SyncLogEntry = { id: number; kind: string; status: 'ok' | 'error'; message: string | null; rows: number | null; startedAt: string };

const PARTS = ['event', 'teams', 'matches', 'rankings', 'oprs', 'coprs', 'statbotics', 'match13'] as const;

export function EventAdmin() {
    const toast = useToast();
    const confirm = useConfirm();
    const [data, setData] = useState<EventsResponse | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [create, setCreate] = useState<null | 'tba' | 'manual' | 'demo'>(null);
    const [busyId, setBusyId] = useState<number | null>(null);
    const [log, setLog] = useState<{ eventId: number; entries: SyncLogEntry[] } | null>(null);
    const [schedule, setSchedule] = useState<EventSummary | null>(null);

    const load = useCallback(async () => {
        try { setData(await api<EventsResponse>('/api/admin/events')); setError(null); }
        catch (e) { setError(e instanceof Error ? e.message : 'Could not load events'); }
    }, []);
    useEffect(() => { load(); }, [load]);

    const setActive = async (e: EventSummary) => {
        if (e.isDemo && data?.events.some(x => !x.isDemo && x.id === data.activeEventId)) {
            if (!(await confirm({ title: `Make the demo "${e.name}" the active event?`, message: 'Scouters will see the demo schedule instead of the real event until you switch back.', confirmLabel: 'Use demo' }))) return;
        }
        await api(`/api/admin/events/${e.id}`, { method: 'PUT', body: { setActive: true } });
        toast({ type: 'success', message: `${e.name} is now the active event.` });
        load();
    };

    const sync = async (e: EventSummary, parts: readonly string[] = PARTS) => {
        setBusyId(e.id);
        try {
            const { results } = await api<{ results: SyncResult[] }>('/api/admin/sync', { body: { eventId: e.id, parts } });
            const bad = results.filter(r => r.status === 'error');
            toast({ type: bad.length ? 'error' : 'success', message: bad.length ? `Sync finished with errors: ${bad.map(b => `${b.part}: ${b.message}`).join('; ')}` : `Synced ${results.filter(r => r.status === 'ok').map(r => `${r.part} (${r.rows ?? 0})`).join(', ')}` });
            load();
        } catch (err) {
            toast({ type: 'error', message: err instanceof Error ? err.message : 'Sync failed' });
        } finally { setBusyId(null); }
    };

    const remove = async (e: EventSummary) => {
        if (!(await confirm({ title: `Delete ${e.name}?`, message: `${e.reportCount ?? 0} reports, the schedule and assignments for this event will be deleted. This cannot be undone.`, confirmLabel: 'Delete event', danger: true }))) return;
        await api(`/api/admin/events/${e.id}`, { method: 'DELETE' });
        toast({ type: 'info', message: `${e.name} deleted.` });
        load();
    };

    const showLog = async (e: EventSummary) => {
        const res = await api<{ syncLog: SyncLogEntry[] }>(`/api/admin/events/${e.id}`);
        setLog({ eventId: e.id, entries: res.syncLog });
    };

    const simulate = async (e: EventSummary) => {
        if (!(await confirm({ title: `Simulate scouting data for ${e.name}?`, message: 'This fills the event with sample data: a report for every robot in every match, a pit report for every team, sample match scores and a sample crew. The demo clock moves to about 60% of the qualification matches. Reports made by real people are kept. To get a clean event again, delete it and create a new demo.', confirmLabel: 'Simulate' }))) return;
        setBusyId(e.id);
        try {
            const r = await api<{ reports: number; pits: number; matches: number }>(`/api/admin/events/${e.id}/simulate`, { method: 'POST' });
            toast({ type: 'success', message: `Simulated ${r.reports} reports and ${r.pits} pit reports over ${r.matches} matches.` });
            load();
        } catch (err) { toast({ type: 'error', message: (err as Error).message }); }
        finally { setBusyId(null); }
    };

    const setClock = async (e: EventSummary, ordinal: number | null) => {
        await api(`/api/admin/events/${e.id}`, { method: 'PUT', body: { demoNowOrdinal: ordinal } });
        load();
    };

    return (
        <div className="flex flex-col h-full">
            <PageHeader
                title="Event"
                back={{ href: '/admin', label: 'Manage' }}
                primary={<Button variant="primary" onClick={() => setCreate('tba')}><PlusIcon className="w-4 h-4" /> <span className="hidden sm:inline">Add event</span><span className="sm:hidden">Add</span></Button>}
                menuItems={[
                    { label: 'Add from The Blue Alliance', icon: CalendarDaysIcon, onSelect: () => setCreate('tba') },
                    { label: 'Add manual event (no TBA)', icon: PlusIcon, onSelect: () => setCreate('manual') },
                    { label: 'Create demo from a past event', icon: BeakerIcon, onSelect: () => setCreate('demo') },
                ]}
            />
            <PageBody>
                <div className="max-w-4xl w-full mx-auto space-y-3">
                    {data && !data.tbaConfigured && (
                        <div role="alert" className="rounded-xl border border-warn/30 bg-warn/[0.07] px-4 py-3 text-sm flex items-start gap-2">
                            <ExclamationTriangleIcon className="w-5 h-5 text-warn shrink-0" />
                            <span><strong>TBA_API_KEY is not set.</strong> Schedules, results and rankings come from The Blue Alliance; add the key to the server environment to enable sync. Manual events still work.</span>
                        </div>
                    )}
                    {error && <div role="alert" className="rounded-xl border border-danger/30 bg-danger/[0.07] px-4 py-3 text-sm text-red-400">{error}</div>}
                    {!data && !error && <SkeletonRows rows={3} height={76} />}
                    {data && data.events.length === 0 && (
                        <Card className="px-6 py-10 text-center border-dashed border-line/15 bg-surface/50">
                            <CalendarDaysIcon className="mx-auto w-8 h-8 text-brand" />
                            <div className="mt-2 font-semibold">No events yet</div>
                            <p className="mt-1 text-sm text-fg-muted">Add the competition from The Blue Alliance, or create a demo from a past event to try everything out.</p>
                            <div className="mt-4 flex flex-wrap justify-center gap-2">
                                <Button variant="primary" onClick={() => setCreate('tba')}>Add from TBA</Button>
                                <Button variant="outline" onClick={() => setCreate('demo')}><BeakerIcon className="w-4 h-4" /> Create demo</Button>
                            </div>
                        </Card>
                    )}
                    {data?.events.map((e, i) => {
                        const active = e.id === data.activeEventId;
                        return (
                            <Card key={e.id} className={clsx('p-4 animate-fade-up', active && 'border-brand/40')} data-testid="event-card" data-event-key={e.key}>
                                <div className="flex flex-wrap items-start gap-x-3 gap-y-2">
                                    <div className="min-w-0 flex-1">
                                        <div className="flex items-center gap-2 flex-wrap">
                                            <h2 className="font-display text-lg font-bold tracking-tight truncate">{e.name}</h2>
                                            {active && <Tag tone="brand">Active</Tag>}
                                            {e.isDemo && <Tag tone="violet">DEMO</Tag>}
                                            {e.source === 'manual' && <Tag tone="muted">Manual</Tag>}
                                        </div>
                                        <div className="mt-0.5 text-sm text-fg-muted flex flex-wrap gap-x-3">
                                            <span className="font-mono text-xs">{e.key}</span>
                                            <span>{e.year}</span>
                                            {e.startDate && <span>{fmtDate(e.startDate)}{e.endDate && e.endDate !== e.startDate ? ` – ${fmtDate(e.endDate)}` : ''}</span>}
                                            {e.isDemo && e.sourceEventKey && <span>from {e.sourceEventKey}</span>}
                                        </div>
                                        <div className="mt-2 flex flex-wrap gap-1.5 text-xs">
                                            <Pill tone="muted"><span className="tabular-nums font-semibold text-fg">{e.teamCount ?? 0}</span> teams</Pill>
                                            <Pill tone="muted"><span className="tabular-nums font-semibold text-fg">{e.matchCount ?? 0}</span> matches</Pill>
                                            <Pill tone="muted"><span className="tabular-nums font-semibold text-fg">{e.reportCount ?? 0}</span> reports</Pill>
                                            <Pill tone={e.tbaSyncedAt ? 'muted' : 'warn'} title={e.tbaSyncedAt ?? ''}>TBA {fmtRelative(e.tbaSyncedAt)}</Pill>
                                            <Pill tone="muted" title={e.statboticsSyncedAt ?? ''}>EPA {fmtRelative(e.statboticsSyncedAt)}</Pill>
                                            <Pill tone="muted" title={e.match13SyncedAt ?? ''}>xP {fmtRelative(e.match13SyncedAt)}</Pill>
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-1.5">
                                        {!active && <Button size="sm" variant="outline" onClick={() => setActive(e)}><CheckCircleIcon className="w-4 h-4" /> Set active</Button>}
                                        {e.source === 'tba' && !e.isDemo && <Button size="sm" variant="secondary" loading={busyId === e.id} onClick={() => sync(e)} title="Sync schedule, results, rankings, EPA and xP"><ArrowPathIcon className="w-4 h-4" /> Sync</Button>}
                                        {e.source === 'manual' && <Button size="sm" variant="secondary" onClick={() => setSchedule(e)}><TableCellsIcon className="w-4 h-4" /> Schedule</Button>}
                                        {(e.isDemo || e.source === 'manual') && <Button size="sm" variant="secondary" loading={busyId === e.id} onClick={() => simulate(e)} title="Generate simulated scouting data"><SparklesIcon className="w-4 h-4" /> Simulate</Button>}
                                        <IconButton label="Sync log" size="sm" onClick={() => showLog(e)}><ClockIcon className="w-4 h-4" /></IconButton>
                                        <IconButton label={`Delete ${e.name}`} size="sm" variant="danger" onClick={() => remove(e)}><TrashIcon className="w-4 h-4" /></IconButton>
                                    </div>
                                </div>
                                {e.isDemo && <DemoClock event={e} onChange={o => setClock(e, o)} />}
                            </Card>
                        );
                    })}
                </div>
            </PageBody>
            {create && <CreateEventDialog kind={create} onClose={() => setCreate(null)} onCreated={() => { setCreate(null); load(); }} />}
            {schedule && <ScheduleDialog event={schedule} onClose={() => setSchedule(null)} onDone={() => { setSchedule(null); load(); }} />}
            {log && (
                <Dialog title="Sync log" onClose={() => setLog(null)} size="md">
                    {log.entries.length === 0 ? <p className="text-sm text-fg-muted pb-3">No syncs yet.</p> : (
                        <ul className="divide-y divide-line/[0.06] pb-3">
                            {log.entries.map(en => (
                                <li key={en.id} className="py-2 flex items-start gap-3 text-sm">
                                    <span className={clsx('mt-1 w-2 h-2 rounded-full shrink-0', en.status === 'ok' ? 'bg-brand' : 'bg-danger')} />
                                    <span className="font-mono text-xs text-fg-muted w-28 shrink-0">{en.kind.replace('sync_', '')}</span>
                                    <span className="flex-1 min-w-0 truncate">{en.status === 'ok' ? `${en.rows ?? 0} rows` : en.message}</span>
                                    <span className="text-xs text-fg-subtle shrink-0">{fmtRelative(en.startedAt)}</span>
                                </li>
                            ))}
                        </ul>
                    )}
                </Dialog>
            )}
        </div>
    );
}

function DemoClock({ event, onChange }: { event: EventSummary; onChange: (ordinal: number | null) => void }) {
    const total = event.matchCount ?? 0;
    const now = event.demoNowOrdinal ?? total;
    const [help, setHelp] = useState(false);
    return (
        <div className="mt-3 rounded-xl border border-violet-400/20 bg-violet-400/[0.06] px-3 py-2.5 flex flex-wrap items-center gap-2 text-sm">
            <ClockIcon className="w-4 h-4 text-violet-300 shrink-0" aria-hidden="true" />
            <div className="min-w-0">
                <div className="text-fg">Demo clock: <strong className="tabular-nums">{now}</strong> of {total} matches played</div>
                <div className="text-xs text-fg-muted">
                    {now <= 0 ? 'The event has not started: every score is hidden.' : now >= total ? 'The event is over: every score is shown.' : `Scores are shown up to match ${now}; later matches are still upcoming.`}
                </div>
            </div>
            <div className="ml-auto flex items-center gap-1.5">
                <IconButton label="How demo events work" size="sm" onClick={() => setHelp(true)}><QuestionMarkCircleIcon className="w-4 h-4" /></IconButton>
                <Button size="sm" variant="ghost" onClick={() => onChange(Math.max(0, now - 1))} disabled={now <= 0}>−1</Button>
                <Button size="sm" variant="ghost" onClick={() => onChange(Math.min(total, now + 1))} disabled={now >= total}>+1</Button>
                <Button size="sm" variant="ghost" onClick={() => onChange(Math.min(total, now + 10))} disabled={now >= total}>+10</Button>
                <Button size="sm" variant="outline" onClick={() => onChange(null)} disabled={event.demoNowOrdinal === null}>Reveal all</Button>
            </div>
            {help && <DemoGuideDialog onClose={() => setHelp(false)} />}
        </div>
    );
}

function DemoGuideDialog({ onClose }: { onClose: () => void }) {
    return (
        <Dialog title="How demo events work" onClose={onClose} size="md" footer={<Button variant="primary" onClick={onClose}>Got it</Button>}>
            <div className="space-y-4 pb-3 text-sm text-fg-muted">
                <section>
                    <h3 className="flex items-center gap-2 font-semibold text-fg"><BeakerIcon className="w-4 h-4 text-violet-300" aria-hidden="true" /> What a demo is</h3>
                    <p className="mt-1">A practice copy of a past event: its real teams and schedule, scouted with this season&apos;s form. It starts clean, with no reports and no matches played, so the team can practise as if the event is about to begin.</p>
                </section>
                <section>
                    <h3 className="flex items-center gap-2 font-semibold text-fg"><ClockIcon className="w-4 h-4 text-violet-300" aria-hidden="true" /> Demo clock</h3>
                    <p className="mt-1">The past event already has a score for every match. The clock decides how many matches count as played.</p>
                    <ul className="mt-1.5 list-disc pl-5 space-y-1">
                        <li><strong className="text-fg">+1 / +10</strong> play the next matches: their scores appear in the schedule, analytics and strategy.</li>
                        <li><strong className="text-fg">−1</strong> goes back one match.</li>
                        <li><strong className="text-fg">Reveal all</strong> shows every score, like a finished event.</li>
                    </ul>
                </section>
                <section>
                    <h3 className="flex items-center gap-2 font-semibold text-fg"><SparklesIcon className="w-4 h-4 text-violet-300" aria-hidden="true" /> Simulate</h3>
                    <p className="mt-1">Optional. Fills the event with sample data so the analytics screens have something to show:</p>
                    <ul className="mt-1.5 list-disc pl-5 space-y-1">
                        <li>A report for every robot in every match, from sample scouters named demo-…, with a few deliberate mistakes.</li>
                        <li>A pit report for every team.</li>
                        <li>Sample match scores that replace the real ones.</li>
                        <li>The clock moves to about 60% of the qualification matches, and the sample crew is assigned to the matches already played.</li>
                    </ul>
                    <p className="mt-1.5">Reports made by real people are kept. There is no undo: for a clean event again, delete the demo and create a new one.</p>
                </section>
            </div>
        </Dialog>
    );
}

function CreateEventDialog({ kind, onClose, onCreated }: { kind: 'tba' | 'manual' | 'demo'; onClose: () => void; onCreated: () => void }) {
    const toast = useToast();
    const [key, setKey] = useState('');
    const [name, setName] = useState('');
    const [year, setYear] = useState(String(new Date().getFullYear()));
    const [setActive, setSetActiveFlag] = useState(true);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const titles = { tba: 'Add event from The Blue Alliance', manual: 'Add manual event', demo: 'Create demo from a past event' };
    const descriptions = {
        tba: 'Enter the TBA event key. The schedule, teams, rankings and EPA are pulled in right away.',
        manual: 'For scrimmages and offseason events without TBA. Paste the schedule afterwards.',
        demo: 'Real schedule and teams from any past event. It starts clean, like a new event: no reports and no matches played. Use Simulate later if you want sample data.',
    };

    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        setBusy(true); setError(null);
        try {
            const body = kind === 'manual'
                ? { source: 'manual', name, year: Number(year), setActive }
                : kind === 'tba' ? { source: 'tba', key: key.trim(), setActive } : { source: 'demo', key: key.trim(), name: name || undefined, setActive };
            const res = await api<{ event: EventSummary; sync: SyncResult[] }>('/api/admin/events', { body });
            const bad = res.sync.filter(s => s.status === 'error');
            toast({ type: bad.length ? 'error' : 'success', message: bad.length ? `Event added, but some sync steps failed: ${bad.map(b => b.part).join(', ')}` : `${res.event.name} is ready.` });
            onCreated();
        } catch (err) {
            setError(err instanceof ApiError ? err.message : 'Could not create the event.');
        } finally { setBusy(false); }
    };

    return (
        <Dialog title={titles[kind]} description={descriptions[kind]} onClose={onClose} size="sm"
            footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" type="submit" form="create-event" loading={busy}>{kind === 'demo' ? 'Create demo' : 'Add event'}</Button></>}>
            <form id="create-event" onSubmit={submit} className="space-y-4 pb-2">
                {kind !== 'manual' && (
                    <Field label="TBA event key" htmlFor="event-key" hint="For example 2026isde1 (find it in the TBA URL)." error={error}>
                        <TextInput id="event-key" autoFocus value={key} onChange={e => setKey(e.target.value)} placeholder={kind === 'demo' ? '2025isde1' : '2026isde1'} invalid={!!error} autoCapitalize="none" />
                    </Field>
                )}
                {kind !== 'tba' && (
                    <Field label={kind === 'demo' ? 'Demo name (optional)' : 'Event name'} htmlFor="event-name" error={kind === 'manual' ? error : undefined}>
                        <TextInput id="event-name" value={name} onChange={e => setName(e.target.value)} placeholder={kind === 'demo' ? 'Demo · Israel District 1' : 'Offseason scrimmage'} />
                    </Field>
                )}
                {kind === 'manual' && (
                    <Field label="Season" htmlFor="event-year" hint="Picks the game rules and the form.">
                        <TextInput id="event-year" inputMode="numeric" value={year} onChange={e => setYear(e.target.value)} />
                    </Field>
                )}
                <label className="flex items-center gap-2.5 text-sm cursor-pointer">
                    <input type="checkbox" className="w-4 h-4 rounded accent-[rgb(var(--c-brand))]" checked={setActive} onChange={e => setSetActiveFlag(e.target.checked)} />
                    Make it the active event for everyone
                </label>
                {kind === 'demo' && <p className="text-xs text-fg-subtle">Creating a demo pulls the event from TBA; it takes a few seconds.</p>}
            </form>
        </Dialog>
    );
}

function ScheduleDialog({ event, onClose, onDone }: { event: EventSummary; onClose: () => void; onDone: () => void }) {
    const toast = useToast();
    const [text, setText] = useState('');
    const [replace, setReplace] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const lines = text.split('\n').filter(l => l.trim()).length;
    const submit = async (e: React.FormEvent) => {
        e.preventDefault(); setBusy(true); setError(null);
        try {
            const r = await api<{ upserted: number; skipped: string[]; teams: number }>(`/api/admin/events/${event.id}/schedule`, { body: { text, replace } });
            toast({ type: 'success', message: `${r.upserted} matches imported, ${r.teams} teams${r.skipped.length ? `, ${r.skipped.length} line(s) skipped` : ''}.` });
            onDone();
        } catch (err) { setError(err instanceof ApiError ? err.message : 'Import failed'); setBusy(false); }
    };
    return (
        <Dialog title={`Schedule for ${event.name}`} description="Paste one match per line: match, red1, red2, red3, blue1, blue2, blue3 (optional time). Tabs from a spreadsheet work." onClose={onClose} size="md"
            footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" type="submit" form="schedule-form" loading={busy} disabled={!text.trim()}>Import {lines ? `${lines} lines` : ''}</Button></>}>
            <form id="schedule-form" onSubmit={submit} className="space-y-3 pb-2">
                <textarea aria-label="Schedule text" value={text} onChange={e => setText(e.target.value)} rows={10} placeholder={'1\t2630\t1690\t3339\t1577\t4590\t1574\n2\t…'}
                    className="w-full rounded-xl bg-surface border border-line/12 px-3 py-2 font-mono text-[13px] text-fg placeholder:text-fg-subtle outline-none focus:border-brand focus:ring-2 focus:ring-brand/25" />
                <label className="flex items-center gap-2.5 text-sm cursor-pointer"><input type="checkbox" className="w-4 h-4 rounded accent-[rgb(var(--c-brand))]" checked={replace} onChange={e => setReplace(e.target.checked)} /> Replace the existing schedule</label>
                {error && <p className="text-red-400 text-xs" role="alert">{error}</p>}
            </form>
        </Dialog>
    );
}
