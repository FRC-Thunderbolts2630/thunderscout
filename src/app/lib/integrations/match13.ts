import 'server-only';
import { parseEventPage } from './match13-parse';

/*
 * match13 xP (expected points) per team. No public API, so we read the event
 * page once per sync (robots.txt allows crawling, Crawl-delay 2).
 * Event keys are TBA keys (e.g. 2026isios).
 */
const BASE = 'https://www.match13.com';

export async function getEventTeamStats(eventKey: string): Promise<Record<number, Record<string, unknown>>> {
    const res = await fetch(`${BASE}/event/${encodeURIComponent(eventKey)}`, {
        cache: 'no-store',
        headers: { Accept: 'text/html', 'User-Agent': 'ThunderScout (FRC scouting app)' },
        signal: AbortSignal.timeout(20_000),
    });
    if (res.status === 404) throw new Error(`match13 has no event ${eventKey}`);
    if (!res.ok) throw new Error(`match13 returned ${res.status}`);
    return parseEventPage(await res.text());
}
