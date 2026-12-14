import clsx from 'clsx';
import Link from 'next/link';
import type { Alliance } from '@/app/lib/types';

/** Team number pill, tinted by alliance; our team gets a brand ring. */
export function TeamChip({ team, alliance, ours, href, className, size = 'md', onClick, selected }: {
    team: number;
    alliance?: Alliance;
    ours?: boolean;
    href?: string;
    className?: string;
    size?: 'sm' | 'md';
    onClick?: () => void;
    selected?: boolean;
}) {
    const cls = clsx(
        'inline-flex items-center justify-center rounded-lg font-display font-bold tabular-nums tracking-tight transition-colors',
        // linked chips are 40 px tall on phones so they are easy to tap
        size === 'sm' ? clsx('px-2 text-sm', href || onClick ? 'h-10 sm:h-7' : 'h-7') : clsx('px-2.5 text-base', href || onClick ? 'h-10 sm:h-9' : 'h-9'),
        alliance === 'red' ? 'bg-danger/10 text-danger' : alliance === 'blue' ? 'bg-info/10 text-info' : 'bg-surface-3 text-fg',
        ours && 'ring-1 ring-brand/70',
        selected && 'ring-2 ring-brand',
        (href || onClick) && 'focus-ring hover:brightness-125 cursor-pointer',
        className
    );
    if (href) return <Link href={href} className={cls}>{team}</Link>;
    if (onClick) return <button type="button" onClick={onClick} className={cls}>{team}</button>;
    return <span className={cls}>{team}</span>;
}
