'use client';

/** Browser-side fetch wrapper for /api/*; same error shape as ThunderPick's picklist-api. */
export class ApiError extends Error {
    constructor(message: string, public status: number, public reason?: string, public body?: unknown) {
        super(message);
    }
}

export async function api<T>(path: string, init: { method?: string; body?: unknown; signal?: AbortSignal; keepalive?: boolean; timeoutMs?: number } = {}): Promise<T> {
    let res: Response;
    const signal = withTimeout(init.signal, init.timeoutMs);
    try {
        res = await fetch(path, {
            method: init.method ?? (init.body !== undefined ? 'POST' : 'GET'),
            headers: init.body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
            body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
            cache: 'no-store',
            signal,
            keepalive: init.keepalive,
        });
    } catch (e) {
        if (init.timeoutMs && (e as Error)?.name === 'TimeoutError') throw new ApiError('No answer from the server (weak signal?)', 0, 'timeout', e);
        throw new ApiError('Network error', 0, 'network', e);
    }
    if (res.status === 204) return undefined as T;
    const text = await res.text();
    let json: any = undefined;
    try { json = text ? JSON.parse(text) : undefined; } catch { /* non-JSON body */ }
    if (!res.ok) throw new ApiError(json?.message ?? `Request failed (${res.status})`, res.status, json?.reason, json);
    return json as T;
}

/** Combine a caller's signal with a timeout (a hanging request on one bar of signal must not block sync). */
export function withTimeout(signal: AbortSignal | undefined, timeoutMs: number | undefined): AbortSignal | undefined {
    if (!timeoutMs) return signal;
    const t = AbortSignal.timeout(timeoutMs);
    if (!signal) return t;
    if (typeof AbortSignal.any === 'function') return AbortSignal.any([signal, t]);
    // Older Safari: combine by hand.
    const c = new AbortController();
    const abort = (s: AbortSignal) => () => c.abort(s.reason);
    signal.addEventListener('abort', abort(signal), { once: true });
    t.addEventListener('abort', abort(t), { once: true });
    return c.signal;
}

export const isOffline = () => typeof navigator !== 'undefined' && navigator.onLine === false;
