'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { CheckCircleIcon, ArrowPathIcon } from '@heroicons/react/24/outline';
import { gameForYear } from '@/game';
import { PageHeader } from '@/app/ui/primitives/page-header';
import { Button } from '@/app/ui/primitives/button';
import { Pill, Tag } from '@/app/ui/primitives/pill';
import { useToast } from '@/app/ui/primitives/toast';
import { useConfirm } from '@/app/ui/primitives/confirm';
import { FormSection } from '@/app/ui/form/form-renderer';
import { useBundle } from '@/app/lib/offline/use-bundle';
import { useSession } from '@/app/lib/auth/use-session';
import { db, type Draft } from '@/app/lib/offline/db';
import { enqueue } from '@/app/lib/offline/outbox';
import { syncNow } from '@/app/lib/offline/sync-engine';
import { pitDraftId } from '@/app/lib/offline/use-outbox';
import { api } from '@/app/lib/client-api';
import { SaveFailedDialog } from '@/app/ui/scout/save-failed';
import type { PitReport, PitReportInput } from '@/app/lib/types';

export function PitForm({ team }: { team: number }) {
    const router = useRouter();
    const toast = useToast();
    const confirm = useConfirm();
    const { session } = useSession();
    const { bundle, loading } = useBundle();
    const event = bundle?.event;
    const game = useMemo(() => (event ? gameForYear(event.year) : null), [event]);
    const draftId = event ? pitDraftId(event.id, team) : null;
    const teamInfo = bundle?.teams.find(t => t.number === team);

    const [answers, setAnswers] = useState<Record<string, unknown> | null>(null);
    const [reportId, setReportId] = useState<string>('');
    const [existing, setExisting] = useState<PitReport | null>(null);
    const [dirty, setDirty] = useState(false);
    const [saving, setSaving] = useState(false);
    const [saveFailed, setSaveFailed] = useState<PitReportInput | null>(null);
    const scouterId = session?.scouterId;

    // Load: draft > server report > defaults
    useEffect(() => {
        if (!game || !draftId || !event || answers) return;
        let cancelled = false;
        (async () => {
            const d = await db().drafts.get(draftId).catch(() => undefined);
            // Only this scouter's own row: on a shared phone, someone else's unsent report keeps its id.
            const outboxItem = await db().outbox.where('eventId').equals(event.id)
                .and(r => r.kind === 'pit' && r.report.teamNumber === team && r.report.source !== 'qr' && (r.scouterId === undefined || r.scouterId === scouterId)).first().catch(() => undefined);
            let server: PitReport | null = null;
            // Short timeout: on one bar of signal the form must still open from the draft or defaults.
            try { server = (await api<{ report: PitReport | null }>(`/api/pit?event=${event.id}&team=${team}`, { timeoutMs: 5000 })).report; } catch { /* offline */ }
            if (cancelled) return;
            setExisting(server);
            const id = outboxItem?.id ?? server?.id ?? crypto.randomUUID();
            setReportId(id);
            if (d) { setAnswers(d.answers); setDirty(true); }
            else if (outboxItem) setAnswers(outboxItem.report.data);
            else if (server) setAnswers(server.data);
            else setAnswers({ ...game.defaultPit });
        })();
        return () => { cancelled = true; };
    }, [game, draftId, event, team, answers, scouterId]);

    useEffect(() => {
        if (!answers || !draftId || !event || !dirty) return;
        const t = setTimeout(() => {
            const d: Draft = { id: draftId, kind: 'pit', eventId: event.id, teamNumber: team, answers, updatedAt: new Date().toISOString() };
            db().drafts.put(d).catch(() => {});
        }, 300);
        return () => clearTimeout(t);
    }, [answers, draftId, event, team, dirty]);

    const set = useCallback((id: string, value: unknown) => { setAnswers(prev => (prev ? { ...prev, [id]: value } : prev)); setDirty(true); }, []);

    const save = async () => {
        if (!game || !answers || !event) return;
        if (!session) { toast({ type: 'error', message: 'Sign in to save. Your answers are kept as a draft on this phone.' }); return; }
        const parsed = game.pitSchema.safeParse(answers);
        if (!parsed.success) { toast({ type: 'error', message: `Check the form: ${parsed.error.issues[0]?.path.join('.')} ${parsed.error.issues[0]?.message}` }); return; }
        setSaving(true);
        const now = new Date().toISOString();
        const report: PitReportInput = {
            id: reportId, kind: 'pit', eventId: event.id, eventKey: event.key, teamNumber: team, gameYear: game.year, formVersion: game.formVersion,
            data: parsed.data as Record<string, unknown>, photos: existing?.photos ?? [], clientCreatedAt: now, clientSubmittedAt: now,
        };
        try {
            await enqueue(report, `Pit · ${team}`, { id: session.scouterId, name: session.name });
            // Believe it only when it reads back: the draft is deleted next.
            if ((await db().outbox.get(report.id))?.report.clientSubmittedAt !== now) throw new Error('not stored');
        } catch {
            // The draft stays; the report can still leave the phone as a QR code.
            setSaving(false); setSaveFailed(report);
            return;
        }
        setSaveFailed(null);
        if (draftId) await db().drafts.delete(draftId).catch(() => {});
        void syncNow();
        toast({ type: 'success', message: `Pit report for ${team} saved.` });
        router.push('/pit');
    };

    const discard = async () => {
        if (!(await confirm({ title: 'Discard your changes?', confirmLabel: 'Discard', danger: true }))) return;
        if (draftId) await db().drafts.delete(draftId);
        setAnswers(null); setDirty(false);
    };

    const title = <span className="flex items-center gap-2"><span className="font-display font-extrabold tabular-nums">{team}</span>{teamInfo?.nickname && <span className="text-fg-muted font-normal truncate">{teamInfo.nickname}</span>}</span>;
    if (loading && !bundle) return <div className="flex flex-col h-dvh"><PageHeader title="Pit" back={{ href: '/pit', label: 'Pits' }} loading /></div>;
    if (!event || !game) return <div className="flex flex-col h-dvh"><PageHeader title="Pit" back={{ href: '/pit', label: 'Pits' }} /><p className="p-6 text-fg-muted">No active event.</p></div>;
    if (!answers) return <div className="flex flex-col h-dvh"><PageHeader title={title} back={{ href: '/pit', label: 'Pits' }} loading busy /></div>;

    return (
        <div className="flex flex-col h-dvh">
            <PageHeader title={title} back={{ href: '/pit', label: 'Pits' }}
                status={existing ? <Pill tone="muted" className="hidden sm:inline-flex">Last by {existing.scouterName}</Pill> : dirty ? <Tag tone="warn">Draft</Tag> : undefined}
                primary={<Button variant="primary" className="hidden sm:inline-flex" loading={saving} onClick={save}><CheckCircleIcon className="w-4 h-4" /> Save pit report</Button>}
                menuItems={[{ label: 'Discard changes', icon: ArrowPathIcon, danger: true, onSelect: discard, disabled: !dirty }]} />
            <form data-testid="pit-form" data-team={team} onSubmit={e => { e.preventDefault(); save(); }} className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-3 sm:px-4 py-3">
                <div className="max-w-2xl mx-auto space-y-5 animate-fade-in">
                    {game.pitForm.sections.map(sec => <FormSection key={sec.id} section={sec} answers={answers} set={set} reportId={reportId} />)}
                    {existing?.photos?.length ? (
                        <section className="space-y-2">
                            <h2 className="font-display text-lg font-bold tracking-tight px-1">Photos already on the server</h2>
                            <div className="grid grid-cols-4 gap-2">
                                {existing.photos.map(p => <img key={p} src={`/api/photos/${p}`} alt={`Team ${team} robot`} className="aspect-square w-full object-cover rounded-xl bg-surface-3" />)}
                            </div>
                        </section>
                    ) : null}
                </div>
            </form>
            <div className="shrink-0 sm:hidden pb-safe bg-bg/90 backdrop-blur-md border-t border-line/[0.07]">
                <div className="flex items-center gap-2 h-16 px-3">
                    <span className="text-xs text-fg-muted flex-1">{dirty ? 'Draft kept on this device' : existing ? `Last saved by ${existing.scouterName}` : 'Not saved yet'}</span>
                    <Button variant="primary" size="lg" loading={saving} onClick={save}><CheckCircleIcon className="w-5 h-5" /> Save</Button>
                </div>
            </div>
            {saveFailed && session && (
                <SaveFailedDialog report={saveFailed} author={{ id: session.scouterId, name: session.name }} retrying={saving} onRetry={save} onClose={() => setSaveFailed(null)} />
            )}
        </div>
    );
}
