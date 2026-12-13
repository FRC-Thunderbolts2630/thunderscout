'use client';

import clsx from 'clsx';
import {
    FlagIcon, SparklesIcon, TrophyIcon, BoltIcon, RocketLaunchIcon, WrenchScrewdriverIcon, EyeIcon, ShieldCheckIcon, FireIcon, LockClosedIcon,
} from '@heroicons/react/24/solid';
import type { BadgeId, LevelInfo } from '@/app/lib/gamification/score';

export const BADGE_ICONS: Record<BadgeId, React.ComponentType<{ className?: string }>> = {
    first: FlagIcon, ten: SparklesIcon, twentyfive: TrophyIcon, streak5: BoltIcon, streak10: RocketLaunchIcon,
    pitcrew: WrenchScrewdriverIcon, sharp: EyeIcon, reliable: ShieldCheckIcon,
};

/** Circular progress toward the next level, with the level number inside. */
export function LevelRing({ level, size = 64, className }: { level: LevelInfo; size?: number; className?: string }) {
    const r = (size - 8) / 2, c = 2 * Math.PI * r;
    const pct = level.xpForNext ? Math.min(1, level.xpIntoLevel / level.xpForNext) : 1;
    return (
        <div className={clsx('relative shrink-0', className)} style={{ width: size, height: size }} role="img" aria-label={`Level ${level.level}, ${level.title}, ${Math.round(pct * 100)}% to the next level`}>
            <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" aria-hidden="true">
                <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgb(var(--c-surface-3))" strokeWidth="6" />
                <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgb(var(--c-brand))" strokeWidth="6" strokeLinecap="round"
                    strokeDasharray={c} strokeDashoffset={c * (1 - pct)} className="motion-safe:transition-[stroke-dashoffset] motion-safe:duration-700" />
            </svg>
            <span className="absolute inset-0 flex flex-col items-center justify-center leading-none" aria-hidden="true">
                <span className="text-[9px] uppercase tracking-wider text-fg-muted font-semibold">Lvl</span>
                <span className="font-display font-extrabold tabular-nums" style={{ fontSize: size * 0.34 }}>{level.level}</span>
            </span>
        </div>
    );
}

export function XpBar({ level, xp }: { level: LevelInfo; xp: number }) {
    const pct = level.xpForNext ? Math.min(100, (level.xpIntoLevel / level.xpForNext) * 100) : 100;
    return (
        <div>
            <div className="flex items-baseline justify-between text-xs">
                <span className="font-semibold text-fg tabular-nums">{xp} XP</span>
                <span className="text-fg-muted">{level.xpForNext ? `${level.xpForNext - level.xpIntoLevel} XP to ${level.nextTitle}` : 'Max level'}</span>
            </div>
            <div className="mt-1.5 h-2 rounded-full bg-surface-3 overflow-hidden" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct)} aria-label="Progress to next level">
                <div className="h-full rounded-full bg-gradient-to-r from-brand-strong to-brand motion-safe:transition-[width] motion-safe:duration-700" style={{ width: `${pct}%` }} />
            </div>
        </div>
    );
}

export function StreakChip({ streak, best }: { streak: number; best: number }) {
    const hot = streak >= 3;
    return (
        <span className={clsx('inline-flex items-center gap-1.5 h-7 rounded-full px-2.5 text-xs font-semibold', hot ? 'bg-warn/15 text-warn' : 'bg-surface-3/70 text-fg-muted')} title={`Best streak ${best}`}>
            <FireIcon className={clsx('w-3.5 h-3.5', hot && 'motion-safe:animate-pulse')} aria-hidden="true" />
            <span className="tabular-nums">{streak}</span> in a row
        </span>
    );
}

export function BadgeChip({ id, label, description, earned, compact }: { id: BadgeId; label: string; description: string; earned: boolean; compact?: boolean }) {
    const Icon = earned ? BADGE_ICONS[id] : LockClosedIcon;
    return (
        <span title={`${label}: ${description}`} aria-label={`${label}${earned ? '' : ' (locked)'}: ${description}`}
            className={clsx('inline-flex items-center gap-1.5 rounded-xl border', compact ? 'h-8 px-2 text-xs' : 'h-10 px-3 text-sm',
                earned ? 'border-brand/30 bg-brand/10 text-brand font-semibold' : 'border-line/10 bg-surface-3/40 text-fg-subtle')}>
            <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
            {!compact && <span className="truncate">{label}</span>}
        </span>
    );
}

export const displayName = (name: string) => name.replace(/^demo-/, '');
