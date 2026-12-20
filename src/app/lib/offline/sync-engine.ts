'use client';

import { db } from './db';
import { canUploadRow, flushOutbox, hasWebLocks, hasWork, recoverInterrupted, rememberSession, PERIODIC_SYNC_TAG, SYNC_TAG, SYNC_TIMEOUT_MS, type FlushOutcome } from './flush';
import { pruneSynced } from './outbox';
import { cachedSessionId } from '@/app/lib/auth/session-cache';

export { canUploadRow, recoverInterrupted, SYNC_TIMEOUT_MS };

export type SyncState = { syncing: boolean; lastSyncAt: string | null; lastError: string | null };

const listeners = new Set<(s: SyncState) => void>();
const sentListeners = new Set<(count: number) => void>();
let state: SyncState = { syncing: false, lastSyncAt: null, lastError: null };
let timer: ReturnType<typeof setTimeout> | null = null;
let backoffMs = 2000;
let started = false;
/** Reports had to wait (no signal, server trouble, app was closed): tell the scouter when they finally go. */
let waited = false;

const emit = () => { for (const l of listeners) l(state); };
const set = (patch: Partial<SyncState>) => { state = { ...state, ...patch }; emit(); };

export const subscribeSync = (l: (s: SyncState) => void) => { listeners.add(l); l(state); return () => { listeners.delete(l); }; };
export const getSyncState = () => state;
/** Called with how many reports went out after having waited on this phone. */
export const subscribeSent = (l: (count: number) => void) => { sentListeners.add(l); return () => { sentListeners.delete(l); }; };

/**
 * Ask the browser to wake the service worker when the network is back, so the queue goes out even with
 * the app closed (Android Chrome; iOS Safari has no Background Sync and sends when the app is opened).
 */
export function requestBackgroundSync(): void {
    if (typeof navigator === 'undefined' || !navigator.serviceWorker?.controller) return;
    navigator.serviceWorker.ready
        .then(reg => (reg as ServiceWorkerRegistration & { sync?: { register(tag: string): Promise<void> } }).sync?.register(SYNC_TAG))
        .catch(() => { /* not supported or not allowed */ });
}

/** After a sign-in, rows this account may send that were parked on 401 go back to the queue. */
export async function resumeAfterSignIn(): Promise<void> {
    const me = cachedSessionId();
    if (me === null) return;
    void rememberSession(me);
    await db().outbox.where('status').equals('auth_required').and(r => canUploadRow(r, me)).modify({ status: 'pending', lastError: undefined });
    void syncNow();
}

/** Send what is waiting. Safe to call often; concurrent calls (and other tabs) coalesce. */
export async function syncNow(): Promise<void> {
    if (state.syncing) return;
    const me = cachedSessionId();
    let work: boolean;
    try { work = await hasWork(me); } catch { return; }
    if (!work) { waited = false; if (state.lastError) set({ lastError: null }); return; }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) { waited = true; requestBackgroundSync(); return; }

    set({ syncing: true });
    let outcome: FlushOutcome;
    try {
        outcome = await flushOutbox(me);
    } catch (e) {
        // A storage error must not leave the engine stuck: report it and try again later.
        outcome = { ran: true, sent: 0, retry: true, auth: false, error: e instanceof Error && e.message ? e.message : 'Could not read the saved reports' };
    }
    if (!outcome.ran) {
        // Another tab or the service worker is uploading; look again shortly in case it left something.
        set({ syncing: false });
        schedule(5000);
        return;
    }
    const now = new Date().toISOString();
    set({ syncing: false, lastError: outcome.error, lastSyncAt: outcome.error ? state.lastSyncAt : now });
    if (outcome.sent > 0 && waited) for (const l of sentListeners) l(outcome.sent);
    if (outcome.retry) {
        waited = true;
        requestBackgroundSync();
        // Jitter, so a full stand of phones does not retry in the same second.
        schedule(backoffMs * (0.75 + Math.random() * 0.5));
        backoffMs = Math.min(backoffMs * 2, 60_000);
    } else {
        backoffMs = 2000;
        if (!outcome.auth) waited = false;
    }
}

function schedule(ms: number) {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => { timer = null; void syncNow(); }, ms);
}

/** Wire the triggers once per page load: start, online, visibility, and a slow heartbeat. */
export function startSyncEngine() {
    if (started || typeof window === 'undefined') return;
    started = true;
    const kick = () => { void syncNow(); };
    window.addEventListener('online', kick);
    // Navigator storage may otherwise be evicted (iOS Safari, low disk); ask once to keep the outbox.
    try { void navigator.storage?.persist?.(); } catch { /* ignore */ }
    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') kick();
        // Leaving with reports still waiting: hand them to the service worker.
        else hasWork(cachedSessionId()).then(work => { if (work) requestBackgroundSync(); }).catch(() => { /* ignore */ });
    });
    setInterval(kick, 60_000);
    void rememberSession(cachedSessionId());
    registerPeriodicSync();
    pruneSynced().catch(() => { /* ignore */ });
    // Without Web Locks nobody can tell a killed tab's rows from a live upload, so only recover at start.
    const recover = hasWebLocks() ? Promise.resolve(0) : recoverInterrupted().catch(() => 0);
    recover.finally(async () => {
        waited = await hasWork(cachedSessionId()).catch(() => false);
        kick();
    });
}

/** Installed app on Android: the browser may also wake the worker now and then, with no page open. */
function registerPeriodicSync() {
    if (!navigator.serviceWorker) return;
    navigator.serviceWorker.ready.then(async reg => {
        const periodic = (reg as ServiceWorkerRegistration & { periodicSync?: { register(tag: string, o: { minInterval: number }): Promise<void> } }).periodicSync;
        if (!periodic) return;
        const status = await navigator.permissions.query({ name: 'periodic-background-sync' as PermissionName });
        if (status.state === 'granted') await periodic.register(PERIODIC_SYNC_TAG, { minInterval: 15 * 60_000 });
    }).catch(() => { /* not supported or not allowed */ });
}
