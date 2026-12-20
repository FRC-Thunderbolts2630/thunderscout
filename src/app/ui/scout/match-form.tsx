'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import clsx from 'clsx';
import { CheckCircleIcon, ExclamationTriangleIcon, PlayIcon, XCircleIcon, ArrowsRightLeftIcon, ArrowPathIcon, PaperAirplaneIcon, PlayCircleIcon } from '@heroicons/react/24/outline';
import { gameForYear } from '@/game';
import { STAGES, STAGE_LABELS, type Stage } from '@/game/types';
import { PageHeader } from '@/app/ui/primitives/page-header';
import { Button } from '@/app/ui/primitives/button';
import { Pill, Tag } from '@/app/ui/primitives/pill';
import { Field, TextInput } from '@/app/ui/primitives/field';
import { MenuSurface } from '@/app/ui/primitives/menu';
import { useConfirm } from '@/app/ui/primitives/confirm';
import { useToast } from '@/app/ui/primitives/toast';
import { FormSection } from '@/app/ui/form/form-renderer';
import { StageStepper } from '@/app/ui/form/stage-stepper';
import { FormBottomBar } from '@/app/ui/form/form-bottom-bar';
import { useMatchTimer, mmss } from '@/app/ui/form/use-match-timer';
import { StationBadge } from './station-badge';
import { useBundle } from '@/app/lib/offline/use-bundle';
import { useSession } from '@/app/lib/auth/use-session';
import { db, type Draft } from '@/app/lib/offline/db';
import { enqueue } from '@/app/lib/offline/outbox';
import { syncNow } from '@/app/lib/offline/sync-engine';
import { matchDraftId } from '@/app/lib/offline/use-outbox';
import { STATIONS, matchLabel, stationLabel, teamAtStation, type Match, type MatchReportInput, type Station } from '@/app/lib/types';
import { Submitted } from '@/app/ui/scout/submitted-view';
import { SaveFailedDialog } from '@/app/ui/scout/save-failed';
import { slotHref } from '@/app/lib/routes';

type Step = Stage | 'review';
const STEPS: Step[] = [...STAGES, 'review'];
type UndoEntry = { id: string; prev: unknown; next: unknown; label: string };

export function MatchForm({ matchKey, station }: { matchKey: string; station: Station }) {
    const router = useRouter();
    const confirm = useConfirm();
    const toast = useToast();
    const { session } = useSession();
    const { bundle, loading } = useBundle();

    const event = bundle?.event;
    const game = useMemo(() => (event ? gameForYear(event.year) : null), [event]);
    const match: Match | undefined = useMemo(() => bundle?.matches.find(m => m.key === matchKey), [bundle, matchKey]);
    const scheduledTeam = match ? teamAtStation(match, station) : undefined;
    const [manualTeam, setManualTeam] = useState<string>('');
    const team = scheduledTeam ?? (Number(manualTeam) || undefined);
    const draftId = event ? matchDraftId(event.id, matchKey, station) : null;

    const [answers, setAnswers] = useState<Record<string, unknown> | null>(null);
    const [touched, setTouched] = useState<Set<string>>(new Set());
    const [step, setStep] = useState<Step>('pregame');
    const [visited, setVisited] = useState<Set<string>>(new Set(['pregame']));
    const [startedAt, setStartedAt] = useState<string | undefined>();
    const [undo, setUndo] = useState<UndoEntry[]>([]);
    const [submitting, setSubmitting] = useState(false);
    const [submittedId, setSubmittedId] = useState<string | null>(null);
    /** Answers came from a report this scouter already submitted for the slot: Submit sends an edit. */
    const [editing, setEditing] = useState(false);
    const [saveFailed, setSaveFailed] = useState<MatchReportInput | null>(null);
    const [switchMenu, setSwitchMenu] = useState<DOMRect | null>(null);
    const openedAt = useRef(Date.now());
    const timer = useMatchTimer(startedAt, game?.matchSeconds ?? { auto: 20, teleop: 140 });

    const scouterId = session?.scouterId;
    /** The submitted answers as loaded for editing, untouched; and the time already spent on that report. */
    const pristine = useRef<Record<string, unknown> | null>(null);
    const earlierSeconds = useRef(0);
    /** The report this scouter already submitted for this slot on this phone, if any (never someone else's, never a QR relay). */
    const myReport = useCallback(async () => {
        if (!event) return undefined;
        return db().outbox.where('eventId').equals(event.id).and(r => {
            const m = r.report as MatchReportInput;
            return r.kind === 'match' && m.matchKey === matchKey && m.station === station && m.source !== 'qr' && (r.scouterId === undefined || r.scouterId === scouterId);
        }).first();
    }, [event, matchKey, station, scouterId]);

    // Load the draft, else the report already submitted for this slot, else defaults, once the game is known.
    useEffect(() => {
        if (!game || !draftId || answers) return;
        let cancelled = false;
        (async () => {
            const d = await db().drafts.get(draftId).catch(() => undefined);
            const mine = d ? undefined : await myReport().catch(() => undefined);
            if (cancelled) return;
            if (d) {
                setAnswers(d.answers); setStartedAt(d.startedAt); if (d.stage) { setStep(d.stage as Step); setVisited(new Set(STEPS.slice(0, STEPS.indexOf(d.stage as Step) + 1))); }
                setTouched(new Set(Object.keys(d.answers).filter(k => d.answers[k] !== (game.defaultAnswers as Record<string, unknown>)[k])));
                toast({ type: 'info', message: 'Restored your draft.' });
            } else if (mine) {
                // Opening a slot that was already submitted must not start from zero: Submit would replace the report with blanks.
                const report = mine.report as MatchReportInput;
                const loaded = { ...game.defaultAnswers, ...report.data };
                pristine.current = loaded; earlierSeconds.current = report.timing?.activeSeconds ?? 0;
                setAnswers(loaded); setStartedAt(report.timing?.startedAt);
                setTouched(new Set([...game.requiredAnswers, ...Object.keys(report.data)]));
                setVisited(new Set(STEPS)); setEditing(true);
            } else setAnswers({ ...game.defaultAnswers });
        })();
        return () => { cancelled = true; };
    }, [game, draftId, answers, toast, myReport]);

    // Autosave the draft (the slot names it, so it is kept even before the team number is known). A report
    // opened for editing only becomes a draft once something changes.
    const latestDraft = useRef<Draft | null>(null);
    useEffect(() => {
        if (!answers || !draftId || !event || answers === pristine.current) return;
        const d: Draft = { id: draftId, kind: 'match', eventId: event.id, matchKey, station, teamNumber: team ?? 0, answers, stage: step, startedAt, updatedAt: new Date().toISOString() };
        latestDraft.current = d;
        const t = setTimeout(() => { if (latestDraft.current === d) db().drafts.put(d).catch(() => {}); }, 300);
        return () => clearTimeout(t);
    }, [answers, draftId, event, team, matchKey, station, step, startedAt]);

    // A phone may kill the tab in the background without warning: write the latest taps the moment the app is left.
    useEffect(() => {
        const flush = () => { const d = latestDraft.current; if (d) db().drafts.put(d).catch(() => {}); };
        const onHide = () => { if (document.visibilityState === 'hidden') flush(); };
        document.addEventListener('visibilitychange', onHide);
        window.addEventListener('pagehide', flush);
        return () => { document.removeEventListener('visibilitychange', onHide); window.removeEventListener('pagehide', flush); };
    }, []);

    const answersRef = useRef<Record<string, unknown> | null>(null);
    answersRef.current = answers;

    const set = useCallback((id: string, value: unknown, meta?: { label?: string }) => {
        const prev = answersRef.current;
        if (!prev) return;
        const entry: UndoEntry = { id, prev: prev[id], next: value, label: meta?.label ?? id };
        const next = { ...prev, [id]: value };
        answersRef.current = next;
        setAnswers(next);
        setUndo(u => [...u.slice(-29), entry]);
        setTouched(t => new Set(t).add(id));
    }, []);

    const doUndo = () => {
        const last = undo[undo.length - 1];
        if (!last || !answersRef.current) return;
        const next = { ...answersRef.current, [last.id]: last.prev };
        answersRef.current = next;
        setAnswers(next);
        setUndo(u => u.slice(0, -1));
        toast({ type: 'info', message: `Undid ${last.label}`, duration: 2500 });
    };

    const noShow = !!(answers && game && answers[game.noShowId] === true);
    const stagesForStepper = STEPS.map(s => ({ key: s, label: s === 'review' ? 'Review' : STAGE_LABELS[s], disabled: noShow && s !== 'pregame' && s !== 'post' && s !== 'review' }));
    const go = (s: Step) => { setStep(s); setVisited(v => new Set(v).add(s)); window.scrollTo({ top: 0 }); };
    const nextStep = () => {
        const i = STEPS.indexOf(step);
        let j = i + 1;
        while (noShow && STEPS[j] && STEPS[j] !== 'post' && STEPS[j] !== 'review') j++;
        if (STEPS[j]) go(STEPS[j]);
    };
    const prevStep = () => {
        const i = STEPS.indexOf(step);
        let j = i - 1;
        while (noShow && j > 0 && STEPS[j] !== 'post' && STEPS[j] !== 'pregame') j--;
        if (j >= 0) go(STEPS[j]);
    };

    const markNoShow = async () => {
        if (!game) return;
        if (!(await confirm({ title: `Mark ${team} as a no-show?`, message: 'Use this when the robot never moved or was not on the field. All scoring stays at zero; you can still add a note.', confirmLabel: 'No-show', danger: true }))) return;
        setAnswers({ ...game.defaultAnswers, [game.noShowId]: true });
        setTouched(new Set(['endClimb', 'defense', 'robotFreeze', game.noShowId]));
        go('review');
    };
    const clearNoShow = () => { if (game) { set(game.noShowId, false, { label: 'no-show' }); go('auto'); } };

    const missing = useMemo(() => (game && answers ? game.requiredAnswers.filter(id => !touched.has(id) && !noShow) : []), [game, answers, touched, noShow]);
    const requiredLabel = (id: string) => game?.matchForm.sections.flatMap(s => s.elements).find(e => e.id === id)?.label ?? id;

    const submit = async () => {
        if (!game || !answers || !event || !team) return;
        if (!session) { toast({ type: 'error', message: 'Sign in to submit. Your answers are kept as a draft on this phone.' }); return; }
        const parsed = game.answersSchema.safeParse(answers);
        if (!parsed.success) { toast({ type: 'error', message: `Check the form: ${parsed.error.issues[0]?.path.join('.')} ${parsed.error.issues[0]?.message}` }); return; }
        setSubmitting(true);
        const derived = game.computeDerived(parsed.data);
        const activeSeconds = earlierSeconds.current + Math.round((Date.now() - openedAt.current) / 1000);
        const flags = game.softFlags(parsed.data, derived, { activeSeconds });
        // Same report id as this scouter's earlier submit for the slot (an edit); another scouter on a shared
        // phone gets their own id, so nobody's report is overwritten.
        const existing = await myReport().catch(() => undefined);
        const id = saveFailed?.id ?? existing?.id ?? crypto.randomUUID();
        const now = new Date().toISOString();
        const report: MatchReportInput = {
            id, kind: 'match', eventId: event.id, eventKey: event.key, matchKey, teamNumber: team, station, gameYear: game.year, formVersion: game.formVersion,
            data: parsed.data as Record<string, unknown>, flags, timing: { startedAt, activeSeconds }, clientCreatedAt: existing?.report.clientCreatedAt ?? now, clientSubmittedAt: now,
        };
        try {
            await enqueue(report, `${match ? matchLabel(match) : matchKey} · ${stationLabel(station)} · ${team}`, { id: session.scouterId, name: session.name });
            // Believe it only when it reads back: the draft is deleted next.
            if ((await db().outbox.get(id))?.report.clientSubmittedAt !== now) throw new Error('not stored');
        } catch {
            // The draft stays; the report can still leave the phone as a QR code.
            setSubmitting(false); setSaveFailed(report);
            return;
        }
        setSaveFailed(null);
        latestDraft.current = null;
        if (draftId) await db().drafts.delete(draftId).catch(() => {});
        void syncNow();
        // Rendered in place (no navigation) so it works with no connection; the URL still deep-links.
        window.history.replaceState(null, '', `/scout/submitted?report=${id}`);
        setSubmittedId(id);
    };

    // ---- loading / errors
    if (submittedId) return <div className="flex flex-col h-dvh"><Submitted id={submittedId} /></div>;
    if (loading && !bundle) return <FormShell title="Loading…" loading />;
    if (!event || !game) return <FormShell title="No active event"><p className="p-6 text-fg-muted">Ask a scouting lead to set up the event.</p></FormShell>;
    if (!match && !team) {
        return (
            <FormShell title={`${matchKey} · ${stationLabel(station)}`}>
                <div className="p-4 max-w-md mx-auto space-y-3">
                    <p className="text-sm text-fg-muted">This match is not in the saved schedule. Enter the team number you are scouting and continue; the report is attached to the match when the schedule syncs.</p>
                    <Field label="Team number" htmlFor="manual-team"><TextInput id="manual-team" inputMode="numeric" autoFocus value={manualTeam} onChange={e => setManualTeam(e.target.value.replace(/\D/g, ''))} /></Field>
                    <Button variant="primary" size="lg" className="w-full" disabled={!Number(manualTeam)} onClick={() => setManualTeam(m => m)}>Continue</Button>
                </div>
            </FormShell>
        );
    }
    if (!answers || !team) return <FormShell title={`${match ? matchLabel(match) : matchKey}`} loading />;

    const sectionsFor = (s: Stage) => game.matchForm.sections.filter(sec => sec.stage === s);
    const title = <span className="flex items-center gap-2"><span>{match ? matchLabel(match) : matchKey}</span><StationBadge station={station} size="sm" /><span className="font-display font-extrabold tabular-nums">{team}</span></span>;
    const timerPill = timer.running
        ? <Pill tone={timer.phase === 'auto' ? 'info' : timer.phase === 'teleop' ? 'brand' : 'muted'} testId="match-timer"><span className="tabular-nums">{mmss(timer.remaining)}</span><span className="hidden sm:inline">{timer.phase === 'auto' ? 'auto' : timer.phase === 'teleop' ? 'teleop' : 'over'}</span></Pill>
        : undefined;
    const undoLabel = undo[undo.length - 1]?.label;
    const isLast = step === 'review';

    return (
        <div className="flex flex-col h-dvh">
            <PageHeader
                title={title}
                back={{ href: '/', label: 'Home' }}
                status={noShow ? <Tag tone="danger">No-show</Tag> : editing ? <Tag tone="info">Editing</Tag> : undefined}
                menuItems={[
                    { label: 'Switch robot…', icon: ArrowsRightLeftIcon, onSelect: () => setSwitchMenu(new DOMRect(window.innerWidth - 260, 60, 1, 1)) },
                    { label: noShow ? 'Not a no-show' : 'Robot did not show', icon: XCircleIcon, onSelect: noShow ? clearNoShow : markNoShow, danger: !noShow },
                    { type: 'separator' },
                    { label: 'Reset form', icon: ArrowPathIcon, danger: true, onSelect: async () => { if (await confirm({ title: 'Reset this report?', message: 'All counts and answers go back to zero.', confirmLabel: 'Reset', danger: true })) { setAnswers({ ...game.defaultAnswers }); setTouched(new Set()); setUndo([]); setStartedAt(undefined); setEditing(false); go('pregame'); } } },
                ]}
            >
                <StageStepper stages={stagesForStepper} current={step} visited={visited} onJump={s => go(s as Step)} timer={timerPill} />
            </PageHeader>
            <MenuSurface open={!!switchMenu} onClose={() => setSwitchMenu(null)} anchor={switchMenu} label="Switch robot" title="Switch robot"
                items={match ? STATIONS.map(s => ({ label: `${stationLabel(s)} · ${teamAtStation(match, s) ?? '—'}`, disabled: s === station, onSelect: () => router.replace(slotHref(matchKey, s)) })) : []} />

            <form data-testid="match-form" data-stage={step} data-match={matchKey} data-station={station} onSubmit={e => e.preventDefault()}
                className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-3 sm:px-4 py-3">
                <div className="max-w-3xl mx-auto space-y-3 animate-fade-in" key={step}>
                    {editing && (
                        <div role="status" data-testid="editing-submitted" className="rounded-xl border border-info/30 bg-info/[0.07] px-4 py-3 text-sm">
                            You already submitted this match. These are your answers: change what is wrong and submit again.
                        </div>
                    )}
                    {step === 'pregame' && (
                        <>
                            <div className="rounded-2xl border border-line/[0.08] bg-surface p-4 text-center">
                                <div className="text-[11px] uppercase tracking-wider font-semibold text-fg-muted">You are scouting</div>
                                <div className="mt-2 flex items-center justify-center gap-3">
                                    <StationBadge station={station} size="lg" />
                                    <span className="font-display text-5xl font-extrabold tabular-nums tracking-tight">{team}</span>
                                </div>
                                <div className="mt-1 text-sm text-fg-muted">{match ? matchLabel(match) : matchKey}{bundle?.teams.find(t => t.number === team)?.nickname ? ` · ${bundle.teams.find(t => t.number === team)!.nickname}` : ''}</div>
                                <button type="button" onClick={e => setSwitchMenu(e.currentTarget.getBoundingClientRect())} className="focus-ring mt-2 inline-flex items-center min-h-11 px-1 -mx-1 text-sm font-semibold text-brand hover:underline rounded-md">Not this robot?</button>
                            </div>
                            {!noShow && (
                                <Button type="button" variant={timer.running ? 'secondary' : 'primary'} size="lg" className="w-full h-14" onClick={() => { setStartedAt(new Date().toISOString()); go('auto'); }}>
                                    <PlayIcon className="w-5 h-5" /> {timer.running ? 'Restart timer' : 'Match started'}
                                </Button>
                            )}
                            <p className="text-xs text-fg-subtle text-center">Tap when the match starts to sync the timer. You can skip it and just count.</p>
                            {event.isDemo && match?.videos?.some(v => v.type === 'youtube') && (
                                <a href={`https://www.youtube.com/watch?v=${match.videos.find(v => v.type === 'youtube')!.key}`} target="_blank" rel="noopener"
                                    className="focus-ring flex items-center justify-center gap-2 h-12 rounded-lg border border-violet-400/30 bg-violet-400/[0.08] text-violet-300 font-semibold text-sm hover:bg-violet-400/15">
                                    <PlayCircleIcon className="w-5 h-5" /> Watch this match (practice scouting)
                                </a>
                            )}
                            {sectionsFor('pregame').map(sec => <FormSection key={sec.id} section={sec} answers={answers} set={set} hideTitle />)}
                            {!noShow && <Button type="button" variant="danger" size="lg" className="w-full" onClick={markNoShow}><XCircleIcon className="w-5 h-5" /> Robot did not show</Button>}
                        </>
                    )}
                    {step !== 'pregame' && step !== 'review' && sectionsFor(step).map(sec => <FormSection key={sec.id} section={sec} answers={answers} set={set} hideTitle={sectionsFor(step).length === 1} />)}
                    {step !== 'pregame' && step !== 'review' && timer.running && timer.phase === 'over' && step !== 'post' && (
                        <div className="rounded-xl border border-warn/30 bg-warn/[0.07] px-4 py-3 text-sm flex items-center gap-2"><ExclamationTriangleIcon className="w-5 h-5 text-warn" /> The match is over. Finish the counts, then continue to Endgame and After the match.</div>
                    )}
                    {step === 'review' && (
                        <Review game={game} answers={answers} missing={missing} requiredLabel={requiredLabel} noShow={noShow} onJump={go} onClearNoShow={clearNoShow} />
                    )}
                </div>
            </form>

            <FormBottomBar
                undoLabel={undoLabel}
                onUndo={undo.length ? doUndo : undefined}
                onBack={step !== 'pregame' ? prevStep : undefined}
                next={isLast
                    ? { label: 'Submit report', onClick: submit, disabled: missing.length > 0 || submitting, loading: submitting, icon: <PaperAirplaneIcon className="w-5 h-5" /> }
                    : { label: step === 'pregame' ? (editing ? 'Next: Auto' : 'Start without timer') : `Next: ${STEPS[STEPS.indexOf(step) + 1] === 'review' ? 'Review' : STAGE_LABELS[STEPS[STEPS.indexOf(step) + 1] as Stage]}`, onClick: nextStep, variant: step === 'pregame' ? 'secondary' : 'primary' }}
            />
            {saveFailed && session && (
                <SaveFailedDialog report={saveFailed} author={{ id: session.scouterId, name: session.name }} retrying={submitting} onRetry={submit} onClose={() => setSaveFailed(null)} />
            )}
        </div>
    );
}

function FormShell({ title, loading, children }: { title: string; loading?: boolean; children?: React.ReactNode }) {
    return (
        <div className="flex flex-col h-dvh">
            <PageHeader title={title} back={{ href: '/', label: 'Home' }} loading={loading} busy={loading} />
            <div className="flex-1 min-h-0 overflow-y-auto">{children}</div>
        </div>
    );
}

function Review({ game, answers, missing, requiredLabel, noShow, onJump, onClearNoShow }: {
    game: ReturnType<typeof gameForYear>; answers: Record<string, unknown>; missing: readonly string[]; requiredLabel: (id: string) => string; noShow: boolean; onJump: (s: Step) => void; onClearNoShow: () => void;
}) {
    const parsed = game.answersSchema.safeParse(answers);
    const derived = parsed.success ? game.computeDerived(parsed.data) : null;
    const rows = game.matchForm.sections.flatMap(sec => sec.elements.filter(e => e.type !== 'photos' && (!e.showWhen || e.showWhen(answers))).map(e => ({ sec, e })));
    const display = (e: (typeof rows)[number]['e']) => {
        const v = answers[e.id];
        if (e.type === 'segmented') return e.options.find(o => o.value === v)?.label ?? '—';
        if (e.type === 'multi') return Array.isArray(v) && v.length ? v.map(x => e.options.find(o => o.value === x)?.label ?? x).join(', ') : '—';
        if (e.type === 'checkbox') return v ? 'Yes' : 'No';
        if (v === undefined || v === '' || v === null) return '—';
        return String(v);
    };
    return (
        <div className="space-y-3">
            {noShow && (
                <div className="rounded-xl border border-danger/30 bg-danger/[0.07] px-4 py-3 text-sm flex items-center gap-2">
                    <XCircleIcon className="w-5 h-5 text-danger shrink-0" /> <span className="flex-1">Marked as a no-show: all scoring is zero.</span>
                    <button type="button" onClick={onClearNoShow} className="underline font-semibold">Not a no-show</button>
                </div>
            )}
            {derived && (
                <div className="grid grid-cols-3 gap-2">
                    {game.summaryCards.slice(0, 3).map(c => (
                        <div key={c.key} className="rounded-2xl border border-line/[0.08] bg-surface px-3 py-2.5">
                            <div className="text-[11px] uppercase tracking-wider font-semibold text-fg-muted truncate">{game.metrics.find(m => m.key === c.metric)?.shortLabel ?? game.metrics.find(m => m.key === c.metric)?.label ?? c.metric}</div>
                            <div className="font-display text-2xl font-extrabold tabular-nums">{derived[c.metric] ?? 0}</div>
                        </div>
                    ))}
                </div>
            )}
            {missing.length > 0 && (
                <div role="alert" className="rounded-xl border border-warn/30 bg-warn/[0.07] px-4 py-3 text-sm">
                    <div className="flex items-center gap-2 font-semibold"><ExclamationTriangleIcon className="w-5 h-5 text-warn" /> Still needed before you submit</div>
                    <ul className="mt-1.5 space-y-1">
                        {missing.map(id => {
                            const sec = game.matchForm.sections.find(s => s.elements.some(e => e.id === id));
                            return <li key={id} className="flex items-center justify-between"><span>{requiredLabel(id)}</span><button type="button" onClick={() => sec?.stage && onJump(sec.stage)} className="font-semibold text-brand underline">Set</button></li>;
                        })}
                    </ul>
                </div>
            )}
            <div className="rounded-2xl border border-line/[0.08] bg-surface divide-y divide-line/[0.06]">
                {rows.map(({ sec, e }) => (
                    <button key={e.id} type="button" onClick={() => sec.stage && onJump(sec.stage)} className={clsx('focus-ring w-full flex items-center justify-between gap-3 px-4 py-2.5 text-left text-sm hover:bg-surface-2', missing.includes(e.id) && 'text-warn')}>
                        <span className="text-fg-muted">{e.label}</span>
                        <span className="font-semibold tabular-nums truncate max-w-[55%]">{display(e)}</span>
                    </button>
                ))}
            </div>
            {missing.length === 0 && <p className="text-center text-sm text-fg-muted flex items-center justify-center gap-1.5"><CheckCircleIcon className="w-4 h-4 text-brand" /> Everything is filled in. Tap Submit report.</p>}
        </div>
    );
}
