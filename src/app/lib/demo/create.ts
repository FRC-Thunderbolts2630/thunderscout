import 'server-only';
import { LATEST_YEAR } from '@/game';
import type { EventSummary } from '@/app/lib/types';
import { upsertEvent } from '@/app/lib/db/events';
import { syncEvent, ALL_PARTS, type SyncResult } from '@/app/lib/integrations/sync';
import type { TbaEvent } from '@/app/lib/integrations/tba';
import { simulateEvent } from './simulate';

/** A sandbox event: real schedule/teams/rankings/EPA from a past TBA event, simulated scouting with the latest game. */
export async function createDemoEvent(src: TbaEvent, name?: string): Promise<{ event: EventSummary; sync: SyncResult[] }> {
    const key = `demo-${src.key}-${Date.now().toString(36)}`;
    const event = await upsertEvent({
        key, name: name ?? `Demo · ${src.name}`, year: LATEST_YEAR, startDate: src.start_date, endDate: src.end_date, timezone: src.timezone,
        source: 'tba', isDemo: true, sourceEventKey: src.key,
    });
    const sync = await syncEvent(event.id, ALL_PARTS);
    const sim = await simulateEvent(event);
    sync.push({ part: 'matches', status: 'ok', rows: sim.reports, message: `simulated ${sim.reports} reports, ${sim.pits} pit reports over ${sim.matches} matches` });
    return { event, sync };
}
