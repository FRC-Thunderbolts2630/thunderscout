import type { Assignment, EventSummary, Match, MatchReport, PitReport, Scouter, Station } from '@/app/lib/types';

// snake_case rows -> camelCase app types.

export const rowToEvent = (r: Record<string, any>): EventSummary => ({
    id: r.id,
    key: r.key,
    name: r.name,
    year: r.year,
    startDate: r.start_date ?? null,
    endDate: r.end_date ?? null,
    timezone: r.timezone ?? null,
    source: r.source,
    isDemo: !!r.is_demo,
    demoNowOrdinal: r.demo_now_ordinal ?? null,
    sourceEventKey: r.source_event_key ?? null,
    tbaSyncedAt: r.tba_synced_at ?? null,
    statboticsSyncedAt: r.statbotics_synced_at ?? null,
    match13SyncedAt: r.match13_synced_at ?? null,
    assignmentsCreatedAt: r.assignments_created_at ?? null,
});

export const rowToMatch = (r: Record<string, any>): Match => ({
    id: r.id,
    eventId: r.event_id,
    key: r.key,
    compLevel: r.comp_level,
    setNumber: r.set_number,
    matchNumber: r.match_number,
    ordinal: r.ordinal,
    scheduledTime: r.scheduled_time ?? null,
    predictedTime: r.predicted_time ?? null,
    actualTime: r.actual_time ?? null,
    redTeams: r.red_teams ?? [],
    blueTeams: r.blue_teams ?? [],
    redScore: r.red_score ?? null,
    blueScore: r.blue_score ?? null,
    winningAlliance: r.winning_alliance ?? null,
    scoreBreakdown: r.score_breakdown ?? null,
    videos: r.videos ?? null,
    isStale: !!r.is_stale,
});

export const rowToScouter = (r: Record<string, any>): Scouter => ({
    id: r.id,
    name: r.name,
    username: r.username,
    role: r.role ?? 'scouter',
    active: !!r.active,
    present: !!r.present,
    mustSetPin: !!r.must_set_pin,
    lockedUntil: r.locked_until && new Date(r.locked_until) > new Date() ? r.locked_until : null,
    lastSeenAt: r.last_seen_at ?? null,
});

export const rowToAssignment = (r: Record<string, any>): Assignment => ({
    id: r.id,
    eventId: r.event_id,
    matchId: r.match_id,
    matchKey: r.match_key ?? r.matches?.key ?? '',
    station: r.station as Station,
    scouterId: r.scouter_id,
    block: r.block ?? null,
    locked: !!r.locked,
});

export const rowToMatchReport = (r: Record<string, any>): MatchReport => ({
    id: r.id,
    eventId: r.event_id,
    matchKey: r.match_key,
    matchId: r.match_id ?? null,
    teamNumber: r.team_number,
    alliance: r.alliance,
    station: r.station,
    scouterId: r.scouter_id,
    scouterName: r.scouter_name,
    gameYear: r.game_year,
    formVersion: r.form_version,
    data: r.data ?? {},
    derived: r.derived ?? {},
    status: r.status,
    flagReason: r.flag_reason ?? null,
    flags: r.flags ?? [],
    source: r.source ?? 'device',
    version: r.version ?? 1,
    clientSubmittedAt: r.client_submitted_at ?? null,
    receivedAt: r.received_at,
    updatedAt: r.updated_at,
});

export const rowToPitReport = (r: Record<string, any>): PitReport => ({
    id: r.id,
    eventId: r.event_id,
    teamNumber: r.team_number,
    scouterId: r.scouter_id,
    scouterName: r.scouter_name,
    gameYear: r.game_year,
    formVersion: r.form_version,
    data: r.data ?? {},
    photos: r.photos ?? [],
    version: r.version ?? 1,
    updatedAt: r.updated_at,
    clientSubmittedAt: r.client_submitted_at ?? null,
});

/** Throw on a Supabase error so route handlers can use one try/catch. */
export function must<T>(res: { data: T | null; error: { message: string; code?: string } | null }, what: string): T {
    if (res.error) {
        const err = new Error(`${what}: ${res.error.message}`) as Error & { code?: string };
        err.code = res.error.code;
        throw err;
    }
    return res.data as T;
}

/** Like must(), for `.single()` queries whose row is guaranteed on success. */
export function mustRow<T>(res: { data: T | null; error: { message: string; code?: string } | null }, what: string): NonNullable<T> {
    const d = must(res, what);
    if (d === null || d === undefined) throw new Error(`${what}: no row returned`);
    return d as NonNullable<T>;
}
