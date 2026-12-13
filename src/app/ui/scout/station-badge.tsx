import clsx from 'clsx';
import { allianceOf, stationLabel, stationShort, type Station } from '@/app/lib/types';

/** "R2" / "B1" pill coloured by alliance. */
export function StationBadge({ station, size = 'md', className }: { station: Station; size?: 'sm' | 'md' | 'lg'; className?: string }) {
    const red = allianceOf(station) === 'red';
    return (
        <span
            aria-label={stationLabel(station)}
            className={clsx(
                'inline-flex items-center justify-center rounded-md font-display font-extrabold tabular-nums tracking-tight shrink-0',
                red ? 'bg-danger/15 text-danger' : 'bg-info/15 text-info',
                { 'h-5 px-1.5 text-[11px]': size === 'sm', 'h-7 px-2 text-sm': size === 'md', 'h-9 px-2.5 text-base': size === 'lg' },
                className
            )}
        >
            {stationShort(station)}
        </span>
    );
}
