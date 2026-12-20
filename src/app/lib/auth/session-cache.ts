import type { Session } from '@/app/lib/types';
import { rememberSession } from '@/app/lib/offline/flush';

/** localStorage mirror of the httpOnly session cookie, so the UI (and the sync engine) know who is signed in offline. */
const KEY = 'thunderscout_session';

export const readCachedSession = (): Session | null => {
    try { const raw = localStorage.getItem(KEY); return raw ? JSON.parse(raw) as Session : null; } catch { return null; }
};
export const writeCachedSession = (s: Session | null) => {
    try { if (s) localStorage.setItem(KEY, JSON.stringify(s)); else localStorage.removeItem(KEY); } catch { /* ignore */ }
    // The service worker uploads in the background and cannot read localStorage.
    if (typeof indexedDB !== 'undefined') void rememberSession(s?.scouterId ?? null);
};
/** The signed-in scouter id from the cached session (null when signed out or not in a browser). */
export const cachedSessionId = (): number | null => readCachedSession()?.scouterId ?? null;
