import 'server-only';

/*
 * Statbotics v3 (no key). https://api.statbotics.io/v3
 * We store each team_event object whole; src/game/<year>/external.ts picks the keys.
 */
const BASE = 'https://api.statbotics.io/v3';

export type StatboticsTeamEvent = {
    team: number; year: number; event: string; team_name?: string;
    epa?: { total_points?: { mean: number; sd: number }; unitless?: number; norm?: number; conf?: [number, number]; breakdown?: Record<string, unknown> };
    record?: unknown; [k: string]: unknown;
};

export async function getTeamEvents(eventKey: string): Promise<StatboticsTeamEvent[]> {
    const out: StatboticsTeamEvent[] = [];
    for (let offset = 0; offset < 2000; offset += 500) {
        const res = await fetch(`${BASE}/team_events?event=${encodeURIComponent(eventKey)}&limit=500&offset=${offset}`, { cache: 'no-store', headers: { Accept: 'application/json' } });
        if (res.status === 404) break;
        if (!res.ok) throw new Error(`Statbotics returned ${res.status}`);
        const page = await res.json() as StatboticsTeamEvent[];
        out.push(...page);
        if (page.length < 500) break;
    }
    return out;
}

/** Flatten `epa.total_points.mean` to `epa_total` etc. so the key map stays simple. */
export function normaliseStatbotics(te: StatboticsTeamEvent): Record<string, unknown> {
    return {
        ...te,
        epa_total: te.epa?.total_points?.mean ?? null,
        epa_sd: te.epa?.total_points?.sd ?? null,
        epa_unitless: te.epa?.unitless ?? null,
        epa_norm: te.epa?.norm ?? null,
    };
}
