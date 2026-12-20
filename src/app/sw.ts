/// <reference lib="webworker" />
import { defaultCache } from '@serwist/next/worker';
import { flushOutbox, rememberedSession, PERIODIC_SYNC_TAG, SYNC_TAG } from '@/app/lib/offline/flush';
import { Serwist, NetworkFirst, NetworkOnly, StaleWhileRevalidate, ExpirationPlugin, type PrecacheEntry, type SerwistGlobalConfig } from 'serwist';

declare global {
    interface WorkerGlobalScope extends SerwistGlobalConfig {
        __SW_MANIFEST: (PrecacheEntry | string)[] | undefined;
    }
}
declare const self: ServiceWorkerGlobalScope;

/*
 * Offline shell for scouting at venues with no signal:
 *  - the app's JS/CSS/fonts/icons are precached at install,
 *  - the scouting forms are static shells (/scout/slot?m=&s=, /pit/team?t=): one cached copy, matched
 *    without the query string, opens every slot and team offline (warmed by lib/offline/warm-cache.ts),
 *  - page navigations try the network briefly, then fall back to the cached page or /offline.html,
 *  - the event bundle (schedule + assignments) is served stale-while-revalidate,
 *  - every other API call is network-only (the outbox in IndexedDB handles submissions),
 *  - Background Sync: when the network returns the browser wakes this worker and it sends the outbox,
 *    even with the app closed (Android Chrome; iOS Safari has no such event and sends when the app opens).
 */
/** Keep in step with SLOT_PATH / PIT_TEAM_PATH in lib/routes.ts (the worker imports only the upload core, lib/offline/flush.ts). */
const SHELL_PAGES = new Set(['/scout/slot', '/pit/team']);

const serwist = new Serwist({
    precacheEntries: self.__SW_MANIFEST,
    skipWaiting: true,
    clientsClaim: true,
    navigationPreload: true,
    runtimeCaching: [
        {
            matcher: ({ request, url }) => request.mode === 'navigate' && SHELL_PAGES.has(url.pathname),
            handler: new NetworkFirst({
                cacheName: 'pages',
                networkTimeoutSeconds: 3,
                matchOptions: { ignoreSearch: true, ignoreVary: true },
                plugins: [new ExpirationPlugin({ maxEntries: 64, maxAgeSeconds: 7 * 24 * 60 * 60 })],
            }),
        },
        {
            matcher: ({ request }) => request.mode === 'navigate',
            handler: new NetworkFirst({
                cacheName: 'pages',
                networkTimeoutSeconds: 3,
                plugins: [new ExpirationPlugin({ maxEntries: 64, maxAgeSeconds: 7 * 24 * 60 * 60 })],
            }),
        },
        {
            matcher: ({ url }) => url.pathname.startsWith('/api/events/') && url.pathname.endsWith('/bundle'),
            handler: new StaleWhileRevalidate({ cacheName: 'event-bundle', plugins: [new ExpirationPlugin({ maxEntries: 4, maxAgeSeconds: 14 * 24 * 60 * 60 })] }),
        },
        {
            matcher: ({ url }) => url.pathname.startsWith('/api/'),
            handler: new NetworkOnly(),
        },
        ...defaultCache,
    ],
    fallbacks: {
        entries: [{ url: '/offline.html', matcher: ({ request }) => request.destination === 'document' }],
    },
});

serwist.addEventListeners();

/**
 * Send the outbox with no page open. The same core as the page (and the same Web Lock, so the two never
 * upload together). Rejecting tells the browser to fire the sync again later.
 */
async function backgroundFlush(): Promise<void> {
    // Woken with no network after all: leave the queue alone and let the browser call again.
    if (self.navigator.onLine === false) throw new Error('Still offline');
    const outcome = await flushOutbox(await rememberedSession());
    if (outcome.retry) throw new Error(outcome.error ?? 'Reports are still waiting');
}

type TaggedEvent = ExtendableEvent & { tag: string };
self.addEventListener('sync' as keyof ServiceWorkerGlobalScopeEventMap, event => {
    const e = event as TaggedEvent;
    if (e.tag === SYNC_TAG) e.waitUntil(backgroundFlush());
});
self.addEventListener('periodicsync' as keyof ServiceWorkerGlobalScopeEventMap, event => {
    const e = event as TaggedEvent;
    // Periodic wake-ups have no retry: a failure simply waits for the next one.
    if (e.tag === PERIODIC_SYNC_TAG) e.waitUntil(backgroundFlush().catch(() => undefined));
});
