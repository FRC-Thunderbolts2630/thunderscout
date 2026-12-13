'use client';

import { useEffect, useState } from 'react';

/** Seconds since `startedAt`, phase by the game's auto/teleop lengths. Ticks every second while mounted. */
export function useMatchTimer(startedAt: string | undefined, seconds: { auto: number; teleop: number }) {
    const [now, setNow] = useState(() => Date.now());
    useEffect(() => {
        if (!startedAt) return;
        const t = setInterval(() => setNow(Date.now()), 1000);
        return () => clearInterval(t);
    }, [startedAt]);
    if (!startedAt) return { running: false as const, elapsed: 0, remaining: 0, phase: 'idle' as const };
    const elapsed = Math.max(0, Math.floor((now - new Date(startedAt).getTime()) / 1000));
    const total = seconds.auto + seconds.teleop;
    const phase = elapsed < seconds.auto ? ('auto' as const) : elapsed < total ? ('teleop' as const) : ('over' as const);
    return { running: true as const, elapsed, remaining: Math.max(0, total - elapsed), phase };
}

export const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
