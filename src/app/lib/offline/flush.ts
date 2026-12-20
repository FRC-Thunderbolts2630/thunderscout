import { db, type OutboxItem, type StoredPhoto } from './db';
import { api, ApiError, withTimeout } from '@/app/lib/client-api';
import type { ReportInput } from '@/app/lib/types';

/*
 * The upload core: sends the outbox (reports first, then pit photos) to the server.
 * It runs in the page (sync-engine.ts) and in the service worker (sw.ts, Background Sync), so it must
 * not touch `window`, `document` or `localStorage`. The caller says who is signed in.
 */

type BatchResult = { id: string; status: 'ok' | 'duplicate' | 'rejected'; reason?: string; retryable?: boolean };

export type FlushOutcome = {
    /** False when another tab or the service worker was already uploading: nothing was done. */
    ran: boolean;
    /** Reports the server confirmed in this run. */
    sent: number;
    /** Something is still waiting and worth another try later (network, server trouble). */
    retry: boolean;
    /** The server asked for a sign-in. */
    auth: boolean;
    error: string | null;
};

/** Upload and photo requests give up after this long, so a hanging request on weak signal cannot block sync. */
export const SYNC_TIMEOUT_MS = 20_000;
const BATCH = 25;
const MAX_ROUNDS = 40;
/** A report the server keeps failing on stops retrying by itself after this many tries and asks for attention. */
const MAX_SERVER_FAILURES = 8;
const LOCK = 'ts-outbox';
const AUTH_MESSAGE = 'Sign in again to upload';

/**
 * May the signed-in account upload this row? Only its author may (a shared phone must not credit A's
 * report to B), except reports a lead relays from a QR handoff and rows from before authors were stamped.
 */
export const canUploadRow = (row: OutboxItem, me: number | null) =>
    me !== null && (row.scouterId === undefined || row.report.source === 'qr' || row.scouterId === me);

async function eligiblePending(me: number | null, skip?: Set<string>): Promise<OutboxItem[]> {
    // Signed out: nothing to send (the server would answer 401 and park the rows as "sign in again").
    if (me === null) return [];
    const rows = await db().outbox.where('status').equals('pending').toArray();
    return rows.filter(r => canUploadRow(r, me) && !skip?.has(r.id)).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

/** Pit photos whose report already reached the server: they upload and attach on their own. */
async function eligiblePhotos(me: number | null): Promise<{ photo: StoredPhoto; row: OutboxItem }[]> {
    if (me === null) return [];
    const photos = await db().photos.where('status').equals('pending').toArray();
    if (photos.length === 0) return [];
    const rows = await db().outbox.bulkGet([...new Set(photos.map(p => p.reportId))]);
    const byId = new Map(rows.filter((r): r is OutboxItem => !!r).map(r => [r.id, r]));
    return photos.flatMap(photo => {
        const row = byId.get(photo.reportId);
        return row && row.status === 'synced' && canUploadRow(row, me) ? [{ photo, row }] : [];
    });
}

/** Is there anything this account could send right now? */
export async function hasWork(me: number | null): Promise<boolean> {
    if (me === null) return false;
    // Rows another tab or the service worker left `uploading`: a flush either finds that uploader still at
    // work (and does nothing) or takes the lock and puts them back in the queue.
    if (hasWebLocks() && await db().outbox.where('status').equals('uploading').count() > 0) return true;
    return (await eligiblePending(me)).length > 0 || (await eligiblePhotos(me)).length > 0;
}

/** Rows left in `uploading` by a tab that was closed or killed mid-upload go back to the queue. */
export async function recoverInterrupted(): Promise<number> {
    return db().outbox.where('status').equals('uploading').modify({ status: 'pending' });
}

const webLocks = (): LockManager | undefined => (typeof navigator !== 'undefined' ? navigator.locks : undefined);
/** With Web Locks only one tab or worker uploads at a time, so whoever holds the lock may recover stale rows. */
export const hasWebLocks = () => !!webLocks();

let busy = false;

/** One uploader at a time: across tabs and the service worker with Web Locks, in this context otherwise. */
async function exclusive<T>(fn: () => Promise<T>): Promise<T | null> {
    if (busy) return null;
    busy = true;
    try {
        const locks = webLocks();
        if (!locks) return await fn();
        return await locks.request(LOCK, { ifAvailable: true }, lock => (lock ? fn() : null));
    } finally {
        busy = false;
    }
}

/** Network trouble or a server that may answer better later: keep the row and try again. */
const isTransient = (e: unknown) => !(e instanceof ApiError) || e.status === 0 || e.status >= 500 || e.status === 408 || e.status === 429;
const messageOf = (e: unknown) => (e instanceof Error && e.message ? e.message : 'Network error');

type Stop = { retry: boolean; auth: boolean; error: string | null };
const GO: Stop | null = null;

/**
 * Write the server's answer for one sent row. If the scouter edited the report while it was uploading,
 * the answer is for the old version: the row stays in the queue with the new one.
 */
async function settle(sent: OutboxItem, change: (row: OutboxItem) => void): Promise<void> {
    await db().outbox.where('id').equals(sent.id).modify((row: OutboxItem) => {
        if (row.report.clientSubmittedAt !== sent.report.clientSubmittedAt) {
            if (row.status === 'uploading') row.status = 'pending';
            return;
        }
        change(row);
    });
}

const backToQueue = (rows: OutboxItem[], error: string) => Promise.all(rows.map(sent => settle(sent, row => {
    row.status = 'pending'; row.attempts += 1; row.lastError = error;
})));

/** Send these rows in one request and record each answer. Returns a reason to stop the run, or null. */
async function sendRows(rows: OutboxItem[], skip: Set<string>, count: { sent: number }): Promise<Stop | null> {
    let results: BatchResult[];
    try {
        ({ results } = await api<{ results: BatchResult[] }>('/api/reports/batch', { body: { reports: rows.map(r => r.report as ReportInput) }, timeoutMs: SYNC_TIMEOUT_MS }));
    } catch (e) {
        if (e instanceof ApiError && e.status === 401) {
            await Promise.all(rows.map(sent => settle(sent, row => { row.status = 'auth_required'; row.lastError = AUTH_MESSAGE; })));
            return { retry: false, auth: true, error: 'Sign in again to upload your reports' };
        }
        if (isTransient(e)) {
            await backToQueue(rows, messageOf(e));
            return { retry: true, auth: false, error: messageOf(e) };
        }
        // The server refused the request itself (400, 403, 413). One bad report must not hold the others:
        // send them one by one, and only the one refused alone is set aside.
        if (rows.length > 1) {
            for (const row of rows) {
                const stop = await sendRows([row], skip, count);
                if (stop) {
                    await backToQueue(rows.slice(rows.indexOf(row) + 1), stop.error ?? 'Network error');
                    return stop;
                }
            }
            return GO;
        }
        await settle(rows[0], row => { row.status = 'rejected'; row.attempts += 1; row.lastError = messageOf(e); });
        return GO;
    }

    const now = new Date().toISOString();
    const byId = new Map((results ?? []).map(r => [r.id, r]));
    let retry = false;
    for (const sent of rows) {
        const r = byId.get(sent.id);
        if (r && (r.status === 'ok' || r.status === 'duplicate')) {
            count.sent += 1;
            await settle(sent, row => { row.status = 'synced'; row.syncedAt = now; row.lastError = undefined; });
        } else if (r && (!r.retryable || sent.attempts + 1 >= MAX_SERVER_FAILURES)) {
            await settle(sent, row => { row.status = 'rejected'; row.attempts += 1; row.lastError = r.reason ?? 'rejected'; });
        } else {
            // No answer for this row, or a server hiccup on it: it stays in the queue for the next run.
            skip.add(sent.id); retry = true;
            await settle(sent, row => { row.status = 'pending'; row.attempts += 1; row.lastError = r?.reason ?? 'No answer for this report'; });
        }
    }
    return retry ? { retry: true, auth: false, error: null } : GO;
}

/** Upload one photo and attach it to its team's pit report. The file name is the photo id, so a retry overwrites. */
async function sendPhoto(photo: StoredPhoto, row: OutboxItem): Promise<Stop | null | 'sent'> {
    const form = new FormData();
    form.append('reportId', photo.reportId);
    form.append('photoId', photo.id);
    form.append('eventId', String(row.eventId));
    form.append('teamNumber', String(row.report.teamNumber));
    form.append('file', photo.blob, `${photo.id}.jpg`);
    let res: Response;
    try {
        res = await fetch('/api/photos', { method: 'POST', body: form, signal: withTimeout(undefined, SYNC_TIMEOUT_MS) });
    } catch (e) {
        return { retry: true, auth: false, error: (e as Error)?.name === 'TimeoutError' ? 'No answer from the server (weak signal?)' : 'Network error' };
    }
    if (res.status === 401) return { retry: false, auth: true, error: 'Sign in again to upload your photos' };
    if (res.status >= 500 || res.status === 408 || res.status === 429) return { retry: true, auth: false, error: 'Photo upload failed' };
    const body = await res.json().catch(() => null) as { path?: string; attached?: boolean; message?: string } | null;
    if (!res.ok) {
        await db().photos.update(photo.id, { status: 'rejected', error: body?.message ?? `Photo refused (${res.status})` });
        return GO;
    }
    // Stored but no pit report to attach it to yet: it stays waiting.
    if (!body?.path || !body.attached) return GO;
    await db().photos.update(photo.id, { status: 'uploaded', path: body.path, error: undefined });
    return 'sent';
}

async function run(me: number | null): Promise<FlushOutcome> {
    const count = { sent: 0 };
    const done = (stop: Stop | null): FlushOutcome => ({ ran: true, sent: count.sent, retry: !!stop?.retry, auth: !!stop?.auth, error: stop?.error ?? null });
    // Holding the lock means no one else is uploading: any `uploading` row was left by a killed tab.
    if (hasWebLocks()) await recoverInterrupted();

    const skip = new Set<string>();
    let waiting: Stop | null = null;
    for (let round = 0; round < MAX_ROUNDS; round++) {
        const rows = (await eligiblePending(me, skip)).slice(0, BATCH);
        if (rows.length === 0) break;
        await db().outbox.where('id').anyOf(rows.map(r => r.id)).modify({ status: 'uploading' });
        let stop: Stop | null;
        try {
            stop = await sendRows(rows, skip, count);
        } finally {
            // Whatever happened, nothing may stay `uploading` (it would never be picked again).
            await db().outbox.where('id').anyOf(rows.map(r => r.id)).and(r => r.status === 'uploading').modify({ status: 'pending' }).catch(() => 0);
        }
        // A stop without an error is a row-level hiccup: the other rows still go.
        if (stop?.auth || stop?.error) return done(stop);
        if (stop) waiting = stop;
    }

    for (const { photo, row } of await eligiblePhotos(me)) {
        const result = await sendPhoto(photo, row);
        if (result && result !== 'sent') return done(result);
    }
    return done(waiting);
}

/**
 * Send everything `me` may send. Safe to call often and from several places at once: a second caller
 * gets `ran: false` while the first is uploading.
 */
export async function flushOutbox(me: number | null): Promise<FlushOutcome> {
    const outcome = await exclusive(() => run(me));
    return outcome ?? { ran: false, sent: 0, retry: false, auth: false, error: null };
}

const SESSION_KEY = 'session';
/** Mirror of the signed-in scouter id for the service worker, which cannot read localStorage. */
export const rememberSession = (scouterId: number | null) =>
    (scouterId === null ? db().meta.delete(SESSION_KEY) : db().meta.put({ key: SESSION_KEY, value: scouterId })).then(() => undefined, () => undefined);
export async function rememberedSession(): Promise<number | null> {
    const row = await db().meta.get(SESSION_KEY).catch(() => undefined);
    return typeof row?.value === 'number' ? row.value : null;
}

/** Background Sync tags the service worker listens for. */
export const SYNC_TAG = 'ts-outbox';
export const PERIODIC_SYNC_TAG = 'ts-outbox-periodic';
