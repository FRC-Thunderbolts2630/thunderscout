import 'server-only';
import { getSupabase } from '@/app/lib/supabase-server';
import type { MatchReport, PitReport, ReportStatus } from '@/app/lib/types';
import { must, rowToMatchReport, rowToPitReport } from './rows';

const MATCH_COLS = 'id, event_id, match_key, match_id, team_number, alliance, station, scouter_id, scouter_name, game_year, form_version, data, derived, status, flag_reason, flags, source, version, client_submitted_at, received_at, updated_at';
const PIT_COLS = 'id, event_id, team_number, scouter_id, scouter_name, game_year, form_version, data, photos, version, client_submitted_at, updated_at';

export type ReportFilter = { team?: number; scouterId?: number; status?: ReportStatus | ReportStatus[]; matchKey?: string; excludeVoid?: boolean };

export async function listMatchReports(eventId: number, f: ReportFilter = {}): Promise<MatchReport[]> {
    let q = getSupabase().from('match_reports').select(MATCH_COLS).eq('event_id', eventId).order('received_at');
    if (f.team !== undefined) q = q.eq('team_number', f.team);
    if (f.scouterId !== undefined) q = q.eq('scouter_id', f.scouterId);
    if (f.matchKey !== undefined) q = q.eq('match_key', f.matchKey);
    if (f.status !== undefined) q = Array.isArray(f.status) ? q.in('status', f.status) : q.eq('status', f.status);
    else if (f.excludeVoid) q = q.neq('status', 'void');
    return (must(await q, 'match reports') ?? []).map(rowToMatchReport);
}

export async function getMatchReport(id: string): Promise<MatchReport | null> {
    const r = must(await getSupabase().from('match_reports').select(MATCH_COLS).eq('id', id).maybeSingle(), 'match report');
    return r ? rowToMatchReport(r) : null;
}

/** Ids of this scouter's reports in the event (so a phone can mark QR-handed reports as synced). */
export async function listReportIdsForScouter(eventId: number, scouterId: number): Promise<string[]> {
    const [m, p] = await Promise.all([
        getSupabase().from('match_reports').select('id').eq('event_id', eventId).eq('scouter_id', scouterId),
        getSupabase().from('pit_reports').select('id').eq('event_id', eventId).eq('scouter_id', scouterId),
    ]);
    return [...(m.data ?? []).map(r => r.id), ...(p.data ?? []).map(r => r.id)];
}

export async function listPitReports(eventId: number): Promise<PitReport[]> {
    const rows = must(await getSupabase().from('pit_reports').select(PIT_COLS).eq('event_id', eventId).order('team_number'), 'pit reports');
    return (rows ?? []).map(rowToPitReport);
}

export async function getPitReport(eventId: number, team: number): Promise<PitReport | null> {
    const r = must(await getSupabase().from('pit_reports').select(PIT_COLS).eq('event_id', eventId).eq('team_number', team).maybeSingle(), 'pit report');
    return r ? rowToPitReport(r) : null;
}

export async function updateMatchReport(id: string, patch: Partial<{ data: Record<string, unknown>; derived: Record<string, number>; status: ReportStatus; flagReason: string | null; flags: string[]; matchId: number | null; teamNumber: number }>, expectedVersion?: number): Promise<MatchReport | 'conflict' | null> {
    const row: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (patch.data !== undefined) row.data = patch.data;
    if (patch.derived !== undefined) row.derived = patch.derived;
    if (patch.status !== undefined) row.status = patch.status;
    if (patch.flagReason !== undefined) row.flag_reason = patch.flagReason;
    if (patch.flags !== undefined) row.flags = patch.flags;
    if (patch.matchId !== undefined) row.match_id = patch.matchId;
    if (patch.teamNumber !== undefined) row.team_number = patch.teamNumber;
    let q = getSupabase().from('match_reports').update(expectedVersion !== undefined ? { ...row, version: expectedVersion + 1 } : row).eq('id', id);
    if (expectedVersion !== undefined) q = q.eq('version', expectedVersion);
    const rows = must(await q.select(MATCH_COLS), 'update match report');
    if (rows?.length) return rowToMatchReport(rows[0]);
    const exists = await getMatchReport(id);
    return exists ? 'conflict' : null;
}

export async function deleteMatchReports(eventId: number, opts: { source?: 'simulated' } = {}): Promise<void> {
    let q = getSupabase().from('match_reports').delete().eq('event_id', eventId);
    if (opts.source) q = q.eq('source', opts.source);
    must(await q, 'delete match reports');
}

/** Bulk insert (demo / seeding). Rows are already derived. */
export async function insertMatchReports(rows: Array<{
    id: string; eventId: number; matchKey: string; matchId: number | null; teamNumber: number; alliance: 'red' | 'blue'; station: string;
    scouterId: number; scouterName: string; gameYear: number; formVersion: string; data: Record<string, unknown>; derived: Record<string, number>;
    status: ReportStatus; flagReason?: string | null; flags?: string[]; source: 'device' | 'qr' | 'simulated'; clientSubmittedAt: string;
}>): Promise<number> {
    const payload = rows.map(r => ({
        id: r.id, event_id: r.eventId, match_key: r.matchKey, match_id: r.matchId, team_number: r.teamNumber, alliance: r.alliance, station: r.station,
        scouter_id: r.scouterId, scouter_name: r.scouterName, game_year: r.gameYear, form_version: r.formVersion, data: r.data, derived: r.derived,
        status: r.status, flag_reason: r.flagReason ?? null, flags: r.flags ?? [], source: r.source, client_created_at: r.clientSubmittedAt, client_submitted_at: r.clientSubmittedAt,
    }));
    for (let i = 0; i < payload.length; i += 200) {
        must(await getSupabase().from('match_reports').upsert(payload.slice(i, i + 200), { onConflict: 'id' }), 'insert match reports');
    }
    return payload.length;
}

export async function upsertPitReports(rows: Array<{
    id: string; eventId: number; teamNumber: number; scouterId: number; scouterName: string; gameYear: number; formVersion: string;
    data: Record<string, unknown>; photos?: string[]; source: 'device' | 'qr' | 'simulated'; clientSubmittedAt: string;
}>): Promise<number> {
    const payload = rows.map(r => ({
        id: r.id, event_id: r.eventId, team_number: r.teamNumber, scouter_id: r.scouterId, scouter_name: r.scouterName, game_year: r.gameYear,
        form_version: r.formVersion, data: r.data, photos: r.photos ?? [], source: r.source, client_created_at: r.clientSubmittedAt, client_submitted_at: r.clientSubmittedAt,
        updated_at: new Date().toISOString(),
    }));
    for (let i = 0; i < payload.length; i += 200) {
        must(await getSupabase().from('pit_reports').upsert(payload.slice(i, i + 200), { onConflict: 'event_id,team_number' }), 'upsert pit reports');
    }
    return payload.length;
}

/** Add one stored photo to a team's pit report (no-op when it is already there). False: no pit report for that team yet. */
export async function appendPitPhoto(eventId: number, teamNumber: number, path: string): Promise<boolean> {
    return !!must(await getSupabase().rpc('append_pit_photo', { p_event_id: eventId, p_team_number: teamNumber, p_path: path }), 'attach pit photo');
}

export async function deletePitReports(eventId: number, opts: { source?: 'simulated' } = {}): Promise<void> {
    let q = getSupabase().from('pit_reports').delete().eq('event_id', eventId);
    if (opts.source) q = q.eq('source', opts.source);
    must(await q, 'delete pit reports');
}

/** Non-void match reports for one robot in one match (duplicate detection). */
export async function listReportsForSlot(eventId: number, matchKey: string, teamNumber: number): Promise<MatchReport[]> {
    const rows = must(await getSupabase().from('match_reports').select(MATCH_COLS).eq('event_id', eventId).eq('match_key', matchKey).eq('team_number', teamNumber).neq('status', 'void'), 'slot reports');
    return (rows ?? []).map(rowToMatchReport);
}

export type MatchReportRow = {
    id: string; eventId: number; matchKey: string; matchId: number | null; teamNumber: number; alliance: 'red' | 'blue'; station: string;
    scouterId: number; scouterName: string; deviceId: string | null; gameYear: number; formVersion: string; data: Record<string, unknown>; derived: Record<string, number>;
    status: ReportStatus; flagReason: string | null; flags: string[]; source: 'device' | 'qr' | 'simulated'; clientCreatedAt: string | null; clientSubmittedAt: string | null;
};

export async function upsertMatchReportRow(r: MatchReportRow): Promise<void> {
    must(await getSupabase().from('match_reports').upsert({
        id: r.id, event_id: r.eventId, match_key: r.matchKey, match_id: r.matchId, team_number: r.teamNumber, alliance: r.alliance, station: r.station,
        scouter_id: r.scouterId, scouter_name: r.scouterName, device_id: r.deviceId, game_year: r.gameYear, form_version: r.formVersion, data: r.data, derived: r.derived,
        status: r.status, flag_reason: r.flagReason, flags: r.flags, source: r.source, client_created_at: r.clientCreatedAt, client_submitted_at: r.clientSubmittedAt,
        updated_at: new Date().toISOString(),
    }, { onConflict: 'id' }), 'upsert match report');
}

export async function flagReports(ids: string[], reason: string): Promise<void> {
    if (!ids.length) return;
    must(await getSupabase().from('match_reports').update({ status: 'flagged', flag_reason: reason, updated_at: new Date().toISOString() }).in('id', ids).neq('status', 'void'), 'flag reports');
}
