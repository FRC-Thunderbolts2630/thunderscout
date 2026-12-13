'use client';

const KEY = 'thunderscout_device';

/** Stable per-browser id (uuid) used to attribute submissions and sessions. */
export function getDeviceId(): string {
    try {
        const cur = localStorage.getItem(KEY);
        if (cur) return cur;
        const id = crypto.randomUUID();
        localStorage.setItem(KEY, id);
        return id;
    } catch {
        return crypto.randomUUID();
    }
}
