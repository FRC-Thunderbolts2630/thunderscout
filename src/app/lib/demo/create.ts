import 'server-only';
import { LATEST_YEAR } from '@/game';
import type { EventSummary } from '@/app/lib/types';
import { upsertEvent, updateEvent } from '@/app/lib/db/events';
import { listMatches, shiftMatchTimes } from '@/app/lib/db/matches';
import { syncEvent, ALL_PARTS, type SyncResult } from '@/app/lib/integrations/sync';
import type { TbaEvent } from '@/app/lib/integrations/tba';

/**
 * A sandbox event: real schedule/teams/rankings/EPA from a past TBA event, played with the latest game.
 * It starts clean, like a newly added event: no reports, no pit reports, no assignments and no match
 * played yet (simulated clock at 0). Simulated scouting is opt-in from the event's Simulate button.
 */
export async function createDemoEvent(src: TbaEvent, name?: string): Promise<{ event: EventSummary; sync: SyncResult[] }> {
    const key = `demo-${src.key}-${Date.now().toString(36)}`;
    const event = await upsertEvent({
        key, name: name ?? `Demo · ${src.name}`, year: LATEST_YEAR, startDate: src.start_date, endDate: src.end_date, timezone: src.timezone,
        source: 'tba', isDemo: true, sourceEventKey: src.key,
    });
    const sync = await syncEvent(event.id, ALL_PARTS);
    await updateEvent(event.id, { demoNowOrdinal: 0 });
    // Line the past schedule up with the wall clock: the first match is about 12 minutes from now.
    const first = (await listMatches(event.id)).find(m => !m.isStale && m.scheduledTime);
    if (first?.scheduledTime) await shiftMatchTimes(event.id, Date.now() + 12 * 60_000 - new Date(first.scheduledTime).getTime());
    return { event: { ...event, demoNowOrdinal: 0 }, sync };
}
