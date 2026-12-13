'use client';

import { db, type OutboxItem } from './db';
import { api, ApiError } from '@/app/lib/client-api';
import type { PitReportInput } from '@/app/lib/types';

type BatchResult = { id: string; status: 'ok' | 'duplicate' | 'rejected'; reason?: string; flags?: string[]; serverStatus?: string };

export type SyncState = { syncing: boolean; lastSyncAt: string | null; lastError: string | null };

const listeners = new Set<(s: SyncState) => void>();
let state: SyncState = { syncing: false, lastSyncAt: null, lastError: null };
let timer: ReturnType<typeof setTimeout> | null = null;
let backoffMs = 2000;
let started = false;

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
        const res = await fetch('/api/photos', { method: 'POST', body: form });
        if (!res.ok) throw new ApiError('Photo upload failed', res.status);
        const { path } = await res.json() as { path: string };
        await db().photos.update(p.id, { status: 'uploaded', path });
        paths.push(path);
    }
    return paths;
}

/** Push up to 25 pending reports. Safe to call often; concurrent calls coalesce. */
export async function syncNow(): Promise<void> {
    if (state.syncing) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    const pending = await db().outbox.where('status').equals('pending').limit(25).toArray();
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
        const { results } = await api<{ results: BatchResult[] }>('/api/reports/batch', { body: { reports } });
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
        if ((await db().outbox.where('status').equals('pending').count()) > 0) schedule(500);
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
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') kick(); });
    setInterval(async () => {
        if ((await db().outbox.where('status').equals('pending').count()) > 0) kick();
    }, 60_000);
    kick();
}
