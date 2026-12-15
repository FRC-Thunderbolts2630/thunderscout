'use client';

import { db, type OutboxItem } from './db';
import { api, ApiError, withTimeout } from '@/app/lib/client-api';
import { cachedSessionId } from '@/app/lib/auth/session-cache';
import type { PitReportInput } from '@/app/lib/types';

type BatchResult = { id: string; status: 'ok' | 'duplicate' | 'rejected'; reason?: string; flags?: string[]; serverStatus?: string };

export type SyncState = { syncing: boolean; lastSyncAt: string | null; lastError: string | null };

const listeners = new Set<(s: SyncState) => void>();
let state: SyncState = { syncing: false, lastSyncAt: null, lastError: null };
let timer: ReturnType<typeof setTimeout> | null = null;
let backoffMs = 2000;
let started = false;

/** Upload and photo requests give up after this long, so a hanging request on weak signal cannot block sync. */
export const SYNC_TIMEOUT_MS = 20_000;
const BATCH = 25;

const emit = () => { for (const l of listeners) l(state); };
const set = (patch: Partial<SyncState>) => { state = { ...state, ...patch }; emit(); };

export const subscribeSync = (l: (s: SyncState) => void) => { listeners.add(l); l(state); return () => { listeners.delete(l); }; };
export const getSyncState = () => state;

/** Upload pending photos for a pit report; returns storage paths. */
async function uploadPhotos(reportId: string): Promise<string[]> {
    const photos = await db().photos.where('reportId').equals(reportId).toArray();
    const paths: string[] = [];
    for (const p of photos) {
        if (p.status === 'uploaded' && p.path) { paths.push(p.path); continue; }
        const form = new FormData();
        form.append('reportId', reportId);
        form.append('file', p.blob, `${p.id}.jpg`);
        const res = await fetch('/api/photos', { method: 'POST', body: form, signal: withTimeout(undefined, SYNC_TIMEOUT_MS) });
        if (!res.ok) throw new ApiError('Photo upload failed', res.status);
        const { path } = await res.json() as { path: string };
        await db().photos.update(p.id, { status: 'uploaded', path });
        paths.push(path);
    }
    return paths;
}

/**
 * May the signed-in account upload this row? Only its author may (a shared phone must not credit A's
 * report to B), except reports a lead relays from a QR handoff and rows from before authors were stamped.
 */
export const canUploadRow = (row: OutboxItem, me: number | null) =>
    me !== null && (row.scouterId === undefined || row.report.source === 'qr' || row.scouterId === me);

async function eligiblePending(): Promise<OutboxItem[]> {
    const me = cachedSessionId();
    // Signed out: nothing to send (the server would answer 401 and park the rows as "sign in again").
    if (me === null) return [];
    const rows = await db().outbox.where('status').equals('pending').toArray();
    return rows.filter(r => canUploadRow(r, me)).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

/** After a sign-in, rows this account may send that were parked on 401 go back to the queue. */
export async function resumeAfterSignIn(): Promise<void> {
    const me = cachedSessionId();
    if (me === null) return;
    await db().outbox.where('status').equals('auth_required').and(r => canUploadRow(r, me)).modify({ status: 'pending', lastError: undefined });
    void syncNow();
}

/** Rows left in `uploading` by a tab that was closed or killed mid-upload go back to the queue. */
export async function recoverInterrupted(): Promise<number> {
    return db().outbox.where('status').equals('uploading').modify({ status: 'pending' });
}

/** Push up to 25 pending reports. Safe to call often; concurrent calls coalesce. */
export async function syncNow(): Promise<void> {
    if (state.syncing) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    const pending = (await eligiblePending()).slice(0, BATCH);
    if (pending.length === 0) { set({ lastError: null }); return; }
    set({ syncing: true });
    const ids = pending.map(p => p.id);
    await db().outbox.where('id').anyOf(ids).modify({ status: 'uploading' });
    try {
        const reports = [];
        for (const item of pending) {
            if (item.kind === 'pit') {
                try {
                    const photos = await uploadPhotos(item.id);
                    reports.push({ ...(item.report as PitReportInput), photos });
                } catch {
                    reports.push(item.report); // send without photos; they retry next round
                }
            } else reports.push(item.report);
        }
        const { results } = await api<{ results: BatchResult[] }>('/api/reports/batch', { body: { reports }, timeoutMs: SYNC_TIMEOUT_MS });
        const now = new Date().toISOString();
        for (const r of results) {
            if (r.status === 'ok' || r.status === 'duplicate') await db().outbox.update(r.id, { status: 'synced', syncedAt: now, lastError: undefined });
            else await db().outbox.update(r.id, { status: 'rejected', lastError: r.reason ?? 'rejected', attempts: (pending.find(p => p.id === r.id)?.attempts ?? 0) + 1 });
        }
        // Anything we sent but got no result for goes back to pending.
        const answered = new Set(results.map(r => r.id));
        await db().outbox.where('id').anyOf(ids.filter(id => !answered.has(id))).modify({ status: 'pending' });
        backoffMs = 2000;
        set({ syncing: false, lastSyncAt: now, lastError: null });
        if ((await eligiblePending()).length > 0) schedule(500);
    } catch (e) {
        const err = e as ApiError;
        if (err instanceof ApiError && err.status === 401) {
            await db().outbox.where('id').anyOf(ids).modify({ status: 'auth_required', lastError: 'Sign in again to upload' });
            set({ syncing: false, lastError: 'Sign in again to upload your reports' });
            return;
        }
        await db().outbox.where('id').anyOf(ids).modify((row: OutboxItem) => { row.status = 'pending'; row.attempts += 1; row.lastError = err?.message ?? 'Network error'; });
        set({ syncing: false, lastError: err?.message ?? 'Network error' });
        schedule(backoffMs);
        backoffMs = Math.min(backoffMs * 2, 60_000);
    }
}

function schedule(ms: number) {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => { timer = null; syncNow(); }, ms);
}

/** Wire the triggers once per page load: start, online, visibility, and a slow heartbeat. */
export function startSyncEngine() {
    if (started || typeof window === 'undefined') return;
    started = true;
    const kick = () => syncNow();
    window.addEventListener('online', kick);
    // Navigator storage may otherwise be evicted (iOS Safari, low disk); ask once to keep the outbox.
    try { void navigator.storage?.persist?.(); } catch { /* ignore */ }
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') kick(); });
    setInterval(async () => {
        if ((await eligiblePending()).length > 0) kick();
    }, 60_000);
    recoverInterrupted().catch(() => 0).finally(kick);
}
