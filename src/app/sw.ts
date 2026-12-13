/// <reference lib="webworker" />
import { defaultCache } from '@serwist/next/worker';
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
 *  - page navigations try the network briefly, then fall back to the cached page or /offline.html,
 *  - the event bundle (schedule + assignments) is served stale-while-revalidate,
 *  - every other API call is network-only (the outbox in IndexedDB handles submissions).
 */
const serwist = new Serwist({
    precacheEntries: self.__SW_MANIFEST,
    skipWaiting: true,
    clientsClaim: true,
    navigationPreload: true,
    runtimeCaching: [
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
