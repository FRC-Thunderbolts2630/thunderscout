'use client';

import { PIT_TEAM_PATH, SLOT_PATH } from '@/app/lib/routes';

/** Pages a scouter needs with no signal. The form shells serve every slot/team (see src/app/sw.ts). */
export const SCOUT_SHELL_PAGES = ['/', '/scout', SLOT_PATH, '/pit', PIT_TEAM_PATH, '/uploads', '/settings'] as const;
/** Extra pages for people who relay QR handoffs. */
export const LEAD_SHELL_PAGES = ['/admin/scan'] as const;

const CACHE = 'pages';
const KEY = 'thunderscout_warmed_at';
const listeners = new Set<() => void>();
/** Re-warm at most this often per phone (every page load would hit the server for nothing). */
const WARM_EVERY_MS = 10 * 60_000;

export const getWarmedAt = (): string | null => { try { return localStorage.getItem(KEY); } catch { return null; } };
export const subscribeWarm = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

let inflight: Promise<boolean> | null = null;

/**
 * Store the scouting pages in the service worker's page cache while online, so they open later with
 * no signal even if the scouter never visited them. Runs from the page so the session cookie is sent
 * (a precache at install time would store the login redirect). Returns true when every page was stored.
 */
export function warmOfflineCache(opts: { lead?: boolean; force?: boolean } = {}): Promise<boolean> {
    if (inflight) return inflight;
    if (typeof window === 'undefined' || !('caches' in window) || !('serviceWorker' in navigator)) return Promise.resolve(false);
    // The service worker is off in dev (next.config.mjs), so there is nothing to warm there.
    if (process.env.NODE_ENV !== 'production') return Promise.resolve(false);
    if (navigator.onLine === false) return Promise.resolve(false);
    const last = getWarmedAt();
    if (!opts.force && last && Date.now() - new Date(last).getTime() < WARM_EVERY_MS) return Promise.resolve(true);
    inflight = (async () => {
        try {
            const cache = await caches.open(CACHE);
            const pages = [...SCOUT_SHELL_PAGES, ...(opts.lead ? LEAD_SHELL_PAGES : [])];
            const results = await Promise.allSettled(pages.map(async path => {
                const res = await fetch(path, { credentials: 'same-origin', cache: 'no-store', signal: AbortSignal.timeout(15_000) });
                // A redirect means the session is gone (login page): do not cache that as the scouting page.
                if (!res.ok || res.redirected || !(res.headers.get('content-type') ?? '').includes('text/html')) throw new Error(`${path}: ${res.status}`);
                await cache.put(new Request(path), res);
            }));
            const ok = results.every(r => r.status === 'fulfilled');
            if (ok) {
                try { localStorage.setItem(KEY, new Date().toISOString()); } catch { /* ignore */ }
                for (const l of listeners) l();
            }
            return ok;
        } catch {
            return false;
        } finally {
            inflight = null;
        }
    })();
    return inflight;
}

/** Forget the warm-up mark (sign-out: the cached pages belong to the previous session). */
export const clearWarmedAt = () => { try { localStorage.removeItem(KEY); } catch { /* ignore */ } for (const l of listeners) l(); };
