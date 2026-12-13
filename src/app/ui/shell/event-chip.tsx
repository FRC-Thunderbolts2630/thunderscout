'use client';

import { CalendarDaysIcon } from '@heroicons/react/24/outline';
import { Pill, Tag } from '@/app/ui/primitives/pill';
import type { EventSummary } from '@/app/lib/types';

/** Compact active-event indicator for page headers. */
export function EventChip({ event }: { event: EventSummary | null | undefined }) {
    if (!event) return null;
    return (
        <span className="hidden sm:inline-flex items-center gap-1.5 min-w-0">
            <Pill tone="muted" icon={CalendarDaysIcon} className="max-w-[16rem]"><span className="truncate">{event.name}</span></Pill>
            {event.isDemo && <Tag tone="violet">DEMO</Tag>}
        </span>
    );
}
