'use client';

let enabled = true;
export const setHaptics = (v: boolean) => { enabled = v; };
export function tap(ms = 10) {
    if (!enabled) return;
    try { navigator.vibrate?.(ms); } catch { /* ignore */ }
}
