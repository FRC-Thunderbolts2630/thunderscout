import { NextResponse } from 'next/server';
import { authErrorResponse, requireSession } from '@/app/lib/auth/session';
import { parseBody, serverError } from '@/app/lib/api-helpers';
import { can } from '@/app/lib/auth/permissions';
import { gameForYear, hasGame } from '@/game';
import { getEvent } from '@/app/lib/db/events';
import { getMatchByKey } from '@/app/lib/db/matches';
import { getScouter } from '@/app/lib/db/scouters';
import { flagReports, getMatchReport, getPitReport, listReportsForSlot, upsertMatchReportRow, upsertPitReports } from '@/app/lib/db/reports';
import { allianceOf, teamAtStation, type EventSummary, type Session } from '@/app/lib/types';
import { batchSchema, reportInputSchema, type BatchResult } from '../schema';

export const dynamic = 'force-dynamic';

/**
 * Idempotent upload of match/pit reports from the phone's outbox (or an admin's QR scanner).
 * One result per input row; a row never fails the whole batch.
 */
export async function POST(request: Request) {
    try {
        const session = await requireSession();
        const { data, error } = await parseBody(request, batchSchema);
        if (error) return error;
        const events = new Map<number, EventSummary | null>();
        const results: BatchResult[] = [];
        for (const raw of data.reports) {
            const parsed = reportInputSchema.safeParse(raw);
            const id = typeof (raw as { id?: unknown })?.id === 'string' ? (raw as { id: string }).id : 'unknown';
            if (!parsed.success) { results.push({ id, status: 'rejected', reason: `invalid_report: ${parsed.error.issues[0]?.message ?? ''}` }); continue; }
            const r = parsed.data;
            try {
                if (!events.has(r.eventId)) events.set(r.eventId, await getEvent(r.eventId));
                const event = events.get(r.eventId);
                if (!event) { results.push({ id: r.id, status: 'rejected', reason: 'unknown_event' }); continue; }
                const year = hasGame(r.gameYear) ? r.gameYear : event.year;
                const game = gameForYear(year);

                // Attribution: the session, unless an admin relays a QR-handed report for someone else.
                let scouter = { id: session.scouterId, name: session.name };
                let source: 'device' | 'qr' = r.source ?? 'device';
                if (source === 'qr' && r.scouter) {
                    if (!can(session.role, 'manageScouting')) { results.push({ id: r.id, status: 'rejected', reason: 'qr_requires_lead' }); continue; }
                    const s = await getScouter(r.scouter.id);
                    scouter = s ? { id: s.id, name: s.name } : { id: session.scouterId, name: session.name };
                } else source = 'device';

                if (r.kind === 'match') results.push(await handleMatch(r, event, year, game, scouter, source, session));
                else results.push(await handlePit(r, event, year, game, scouter, source));
            } catch (e) {
                // Our failure (database hiccup), not the report's: the phone keeps it queued and retries by itself.
                console.error('Could not store report', r.id, e);
                results.push({ id: r.id, status: 'rejected', reason: 'server_error', retryable: true });
            }
        }
        return NextResponse.json({ results });
    } catch (e) {
        return authErrorResponse(e) ?? serverError(e, 'Could not store the reports.');
    }
}

type Game = ReturnType<typeof gameForYear>;

async function handleMatch(r: Extract<import('zod').infer<typeof reportInputSchema>, { kind: 'match' }>, event: EventSummary, year: number, game: Game, scouter: { id: number; name: string }, source: 'device' | 'qr', session: Session): Promise<BatchResult> {
    const answers = game.answersSchema.safeParse(r.data);
    if (!answers.success) return { id: r.id, status: 'rejected', reason: `invalid_answers: ${answers.error.issues[0]?.path.join('.')} ${answers.error.issues[0]?.message}` };
    const derived = game.computeDerived(answers.data);

    const existing = await getMatchReport(r.id);
    if (existing && existing.clientSubmittedAt && new Date(existing.clientSubmittedAt) >= new Date(r.clientSubmittedAt)) {
        return { id: r.id, status: 'duplicate', serverStatus: existing.status };
    }

    const match = await getMatchByKey(r.matchKey);
    const flags = [...r.flags, ...game.softFlags(answers.data, derived, { activeSeconds: r.timing?.activeSeconds })];
    let status: 'submitted' | 'flagged' = 'submitted';
    let flagReason: string | null = null;
    if (match && match.eventId === event.id && teamAtStation(match, r.station) !== r.teamNumber) {
        status = 'flagged'; flagReason = 'team_mismatch';
    }
    const others = (await listReportsForSlot(event.id, r.matchKey, r.teamNumber)).filter(o => o.id !== r.id && o.scouterId !== scouter.id);
    if (others.length) {
        status = 'flagged'; flagReason = flagReason ?? 'duplicate_slot';
        await flagReports(others.map(o => o.id), 'duplicate_slot');
    }

    await upsertMatchReportRow({
        id: r.id, eventId: event.id, matchKey: r.matchKey, matchId: match && match.eventId === event.id ? match.id : null,
        teamNumber: r.teamNumber, alliance: allianceOf(r.station), station: r.station,
        scouterId: scouter.id, scouterName: scouter.name, deviceId: session.deviceId || null, gameYear: year, formVersion: r.formVersion,
        data: answers.data as Record<string, unknown>, derived, status, flagReason, flags, source,
        clientCreatedAt: r.clientCreatedAt, clientSubmittedAt: r.clientSubmittedAt,
    });
    return { id: r.id, status: 'ok', flags, serverStatus: status };
}

async function handlePit(r: Extract<import('zod').infer<typeof reportInputSchema>, { kind: 'pit' }>, event: EventSummary, year: number, game: Game, scouter: { id: number; name: string }, source: 'device' | 'qr'): Promise<BatchResult> {
    const parsed = game.pitSchema.safeParse(r.data);
    if (!parsed.success) return { id: r.id, status: 'rejected', reason: `invalid_pit: ${parsed.error.issues[0]?.path.join('.')} ${parsed.error.issues[0]?.message}` };
    const existing = await getPitReport(event.id, r.teamNumber);
    // Both times come from phones (never the server clock): a resend, or a report older than the one we
    // hold (a phone that was offline for hours), changes nothing. Its photos still attach on their own.
    const storedAt = existing?.clientSubmittedAt ?? (existing?.id === r.id ? existing.updatedAt : null);
    if (existing && storedAt && new Date(storedAt) >= new Date(r.clientSubmittedAt)) {
        return { id: r.id, status: 'duplicate' };
    }
    // One pit report per team per event: keep the existing row id, replace its content. Photos are only
    // ever added: another phone's photos must survive an upload from a phone that never saw them.
    const photos = [...new Set([...(existing?.photos ?? []), ...r.photos])];
    await upsertPitReports([{
        id: existing?.id ?? r.id, eventId: event.id, teamNumber: r.teamNumber, scouterId: scouter.id, scouterName: scouter.name,
        gameYear: year, formVersion: r.formVersion, data: parsed.data as Record<string, unknown>, photos, source, clientSubmittedAt: r.clientSubmittedAt,
    }]);
    return { id: r.id, status: 'ok' };
}
