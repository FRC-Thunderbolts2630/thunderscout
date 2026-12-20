// Shared app types (season-agnostic). Season-specific answer shapes live in src/game/<year>.

export type Role = 'scouter' | 'super_scouter' | 'lead' | 'strategy' | 'admin';
export const ROLES: readonly Role[] = ['scouter', 'super_scouter', 'lead', 'strategy', 'admin'];
export const ROLE_LABELS: Record<Role, string> = { scouter: 'Scouter', super_scouter: 'Super scouter', lead: 'Lead scouter', strategy: 'Drive team / strategy', admin: 'Admin' };

export type Session = {
    scouterId: number;
    name: string;
    username: string;
    role: Role;
    deviceId: string;
    ourTeam: number;
};

export type Alliance = 'red' | 'blue';
export type Station = 'red1' | 'red2' | 'red3' | 'blue1' | 'blue2' | 'blue3';
export const STATIONS: readonly Station[] = ['red1', 'red2', 'red3', 'blue1', 'blue2', 'blue3'];
export const allianceOf = (s: Station): Alliance => (s.startsWith('red') ? 'red' : 'blue');
export const stationIndex = (s: Station): 0 | 1 | 2 => (Number(s.slice(-1)) - 1) as 0 | 1 | 2;
export const stationLabel = (s: Station) => `${allianceOf(s) === 'red' ? 'Red' : 'Blue'} ${Number(s.slice(-1))}`;
export const stationShort = (s: Station) => `${allianceOf(s) === 'red' ? 'R' : 'B'}${Number(s.slice(-1))}`;

export type CompLevel = 'qm' | 'ef' | 'qf' | 'sf' | 'f';

export type EventSummary = {
    id: number;
    key: string;
    name: string;
    year: number;
    startDate: string | null;
    endDate: string | null;
    timezone: string | null;
    source: 'tba' | 'manual';
    isDemo: boolean;
    demoNowOrdinal: number | null;
    sourceEventKey: string | null;
    tbaSyncedAt: string | null;
    statboticsSyncedAt: string | null;
    match13SyncedAt: string | null;
    /** When the lead pressed "Create assignments"; automatic rebuilds only run after that. */
    assignmentsCreatedAt: string | null;
    teamCount?: number;
    matchCount?: number;
    reportCount?: number;
};

export type Team = { number: number; name: string | null; nickname: string | null; city: string | null; country: string | null };

export type Match = {
    id: number;
    eventId: number;
    key: string;
    compLevel: CompLevel;
    setNumber: number;
    matchNumber: number;
    ordinal: number;
    scheduledTime: string | null;
    predictedTime: string | null;
    actualTime: string | null;
    redTeams: number[];
    blueTeams: number[];
    redScore: number | null;
    blueScore: number | null;
    winningAlliance: Alliance | '' | null;
    scoreBreakdown: { red?: Record<string, unknown>; blue?: Record<string, unknown> } | null;
    videos: { type: string; key: string }[] | null;
    isStale: boolean;
};

/** "Q12", "SF2-1", "F1" */
export function matchLabel(m: Pick<Match, 'compLevel' | 'setNumber' | 'matchNumber'>): string {
    switch (m.compLevel) {
        case 'qm': return `Q${m.matchNumber}`;
        case 'ef': return `EF${m.setNumber}-${m.matchNumber}`;
        case 'qf': return `QF${m.setNumber}-${m.matchNumber}`;
        case 'sf': return `SF${m.setNumber}-${m.matchNumber}`;
        case 'f': return `F${m.matchNumber}`;
    }
}

export const teamAtStation = (m: Pick<Match, 'redTeams' | 'blueTeams'>, s: Station): number | undefined =>
    (allianceOf(s) === 'red' ? m.redTeams : m.blueTeams)[stationIndex(s)];

export type Scouter = {
    id: number;
    name: string;
    username: string;
    role: Role;
    active: boolean;
    present: boolean;
    /** No PIN yet: the user chooses one at first login. */
    mustSetPin: boolean;
    lockedUntil: string | null;
    lastSeenAt: string | null;
};

export type Assignment = {
    id: number;
    eventId: number;
    matchId: number;
    matchKey: string;
    station: Station;
    scouterId: number;
    block: number | null;
    /** Set by hand by a lead: automatic rebalancing leaves it alone. */
    locked: boolean;
};

export type ReportStatus = 'submitted' | 'flagged' | 'void';
export type ReportSource = 'device' | 'qr' | 'simulated';

/** A match report as the client composes it (season-agnostic envelope). */
export type MatchReportInput = {
    id: string;                       // client uuid
    kind: 'match';
    eventId: number;
    eventKey: string;
    matchKey: string;
    teamNumber: number;
    station: Station;
    gameYear: number;
    formVersion: string;
    data: Record<string, unknown>;
    flags: string[];
    timing?: { startedAt?: string; activeSeconds?: number };
    clientCreatedAt: string;
    clientSubmittedAt: string;
    source?: ReportSource;
    /** Only honoured for QR-sourced rows posted by an admin. */
    scouter?: { id: number; name: string };
};

export type PitReportInput = {
    id: string;
    kind: 'pit';
    eventId: number;
    eventKey: string;
    teamNumber: number;
    gameYear: number;
    formVersion: string;
    data: Record<string, unknown>;
    photos: string[];
    clientCreatedAt: string;
    clientSubmittedAt: string;
    source?: ReportSource;
    scouter?: { id: number; name: string };
};

export type ReportInput = MatchReportInput | PitReportInput;

export type MatchReport = {
    id: string;
    eventId: number;
    matchKey: string;
    matchId: number | null;
    teamNumber: number;
    alliance: Alliance;
    station: Station;
    scouterId: number;
    scouterName: string;
    gameYear: number;
    formVersion: string;
    data: Record<string, unknown>;
    derived: Record<string, number>;
    status: ReportStatus;
    flagReason: string | null;
    flags: string[];
    source: ReportSource;
    version: number;
    clientSubmittedAt: string | null;
    receivedAt: string;
    updatedAt: string;
};

export type PitReport = {
    id: string;
    eventId: number;
    teamNumber: number;
    scouterId: number;
    scouterName: string;
    gameYear: number;
    formVersion: string;
    data: Record<string, unknown>;
    photos: string[];
    version: number;
    /** When the scouter saved it on their phone (null for seeded rows). */
    clientSubmittedAt?: string | null;
    updatedAt: string;
};

/** Everything a phone needs to scout offline. */
export type EventBundle = {
    event: EventSummary;
    ourTeam: number;
    teams: Team[];
    matches: Match[];
    assignments: Assignment[];
    scouters: Pick<Scouter, 'id' | 'name'>[];
    /** Report ids the server already has from this scouter (lets the phone mark QR-handed reports synced). */
    syncedReportIds: string[];
    pitDone: number[];
    fetchedAt: string;
};
