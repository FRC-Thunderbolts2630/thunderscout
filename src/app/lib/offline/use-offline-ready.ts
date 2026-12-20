'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import { getWarmedAt, subscribeWarm } from './warm-cache';

export type OfflineReady = {
    /** A service worker controls this page (app files are cached). */
    worker: boolean;
    /** When the scouting pages were last stored for offline use. */
    warmedAt: string | null;
    /** The browser promised not to evict this site's storage. */
    persisted: boolean | null;
    /** iPhone/iPad Safari tab (not added to the Home Screen): storage may be cleared after a week unused. */
    iosTab: boolean;
    /** The phone is almost out of storage: saving a report may fail. */
    lowSpace: boolean;
    /** Everything needed to scout with no signal is in place. */
    ready: boolean;
};

/** Room for a day of reports and a few pit photos. */
const LOW_SPACE_BYTES = 20 * 1024 * 1024;

/** Is this phone ready to scout with no signal? Shown on the scouter home so a lead can check at the door. */
export function useOfflineReady(): OfflineReady {
    const warmedAt = useSyncExternalStore(subscribeWarm, getWarmedAt, () => null);
    const [worker, setWorker] = useState(false);
    const [persisted, setPersisted] = useState<boolean | null>(null);
    const [iosTab, setIosTab] = useState(false);
    const [lowSpace, setLowSpace] = useState(false);

    useEffect(() => {
        const sw = navigator.serviceWorker;
        const update = () => setWorker(!!sw?.controller);
        update();
        sw?.addEventListener('controllerchange', update);
        navigator.storage?.persisted?.().then(setPersisted).catch(() => setPersisted(null));
        navigator.storage?.estimate?.().then(e => setLowSpace(e.quota !== undefined && e.usage !== undefined && e.quota - e.usage < LOW_SPACE_BYTES)).catch(() => { /* unknown */ });
        const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
        const standalone = window.matchMedia?.('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
        setIosTab(ios && !standalone);
        return () => sw?.removeEventListener('controllerchange', update);
    }, []);

    return { worker, warmedAt, persisted, iosTab, lowSpace, ready: worker && !!warmedAt };
}
