/*
 * Scouting as a game: XP, levels, streaks and badges, computed from what scouters actually did.
 * Pure and season-agnostic (no game fields), so the server leaderboard and the phone's
 * "+XP" celebration use the same rules.
 */

export const XP = {
    report: 5,           // every match report
    note: 2,             // you wrote a useful note (10+ characters)
    streakStep: 1,       // per consecutive assigned match scouted beyond the first, capped
    streakCap: 5,
    pit: 5,              // pit report
    accuracyMax: 5,      // per checked match, scaled by accuracy (SPR); see accuracyFor
    accuracyMinChecked: 5, // checked matches needed before accuracy counts
} as const;

export const LEVELS: readonly { xp: number; title: string }[] = [
    { xp: 0, title: 'Rookie' }, { xp: 40, title: 'Scout' }, { xp: 100, title: 'Spotter' }, { xp: 180, title: 'Tracker' },
    { xp: 280, title: 'Analyst' }, { xp: 400, title: 'Strategist' }, { xp: 550, title: 'Lead Scout' }, { xp: 750, title: 'Master Scout' },
    { xp: 1000, title: 'Legend' }, { xp: 1300, title: 'Hall of Fame' },
];

export type BadgeId = 'first' | 'ten' | 'twentyfive' | 'streak5' | 'streak10' | 'pitcrew' | 'sharp' | 'reliable';
export const BADGES: readonly { id: BadgeId; label: string; description: string }[] = [
    { id: 'first', label: 'First report', description: 'Submit your first match report' },
    { id: 'ten', label: 'Double digits', description: '10 match reports' },
    { id: 'twentyfive', label: 'Quarter century', description: '25 match reports' },
    { id: 'streak5', label: 'On a roll', description: '5 assigned matches in a row' },
    { id: 'streak10', label: 'Unstoppable', description: '10 assigned matches in a row' },
    { id: 'pitcrew', label: 'Pit crew', description: '5 pit reports' },
    { id: 'sharp', label: 'Sharp eye', description: 'Top 3 scouter accuracy (SPR) over 5+ alliances' },
    { id: 'reliable', label: 'Never missed', description: '8+ assigned matches played, none missed' },
];

export type LevelInfo = { level: number; title: string; xpIntoLevel: number; xpForNext: number | null; nextTitle: string | null };

export function levelFor(xp: number): LevelInfo {
    let i = 0;
    while (i + 1 < LEVELS.length && xp >= LEVELS[i + 1].xp) i++;
    const next = LEVELS[i + 1];
    return { level: i + 1, title: LEVELS[i].title, xpIntoLevel: xp - LEVELS[i].xp, xpForNext: next ? next.xp - LEVELS[i].xp : null, nextTitle: next?.title ?? null };
}

const hasNote = (data: Record<string, unknown>) => Object.values(data).some(v => typeof v === 'string' && v.trim().length >= 10);

/** XP for one match report, without the streak and accuracy bonuses (the phone shows this right after submit). */
export const xpForReport = (data: Record<string, unknown>) => XP.report + (hasNote(data) ? XP.note : 0);

export type GameInput = {
    scouters: { id: number; name: string }[];
    matches: { key: string; ordinal: number; played: boolean }[];
    assignments: { matchKey: string; station: string; scouterId: number }[];
    reports: { scouterId: number; matchKey: string; station: string; status: string; data: Record<string, unknown> }[];
    pits: { scouterId: number }[];
    spr?: { scouterId: number; spr: number; alliances: number }[];
    /** Average official points one robot contributes at this event: turns SPR (error points) into a 0–100% accuracy. */
    sprScale?: number;
};

/**
 * Accuracy from SPR: 100% when no error is attributed to the scouter, 0% when the attributed error
 * is as large as a whole average robot's score. Null until enough matches could be checked.
 */
export function accuracyFor(spr: { spr: number; alliances: number } | undefined, scale: number | undefined): number | null {
    if (!spr || !scale || scale <= 0 || spr.alliances < XP.accuracyMinChecked) return null;
    return Math.round(Math.min(1, Math.max(0, 1 - Math.max(0, spr.spr) / scale)) * 100);
}

export type ScouterStats = {
    scouterId: number;
    name: string;
    xp: number;
    /** 0–100, from SPR; null until enough of the scouter's matches could be checked against official scores. */
    accuracy: number | null;
    /** Raw SPR (error points attributed to the scouter, lower is better); null when none of their matches could be checked. */
    spr: number | null;
    /** Matches of this scouter that could be checked (all three robots scouted and an official score). */
    checked: number;
    /** XP earned from accuracy, already included in xp. */
    accuracyXp: number;
    level: LevelInfo;
    reports: number;
    pits: number;
    assignedPlayed: number;
    assignedDone: number;
    missed: number;
    streak: number;
    bestStreak: number;
    upcoming: number;
    badges: BadgeId[];
    rank: number;
};

export function computeGame(input: GameInput): ScouterStats[] {
    const ordinal = new Map(input.matches.map(m => [m.key, m]));
    const sharp = new Set(
        [...(input.spr ?? [])].filter(s => s.alliances >= 5).sort((a, b) => a.spr - b.spr).slice(0, 3).map(s => s.scouterId)
    );
    const sprBy = new Map((input.spr ?? []).map(s => [s.scouterId, s]));
    const stats = input.scouters.map(sc => {
        const mine = input.reports.filter(r => r.scouterId === sc.id && r.status !== 'void');
        let xp = 0;
        for (const r of mine) xp += xpForReport(r.data);
        const reported = new Set(mine.map(r => `${r.matchKey}:${r.station}`));
        const myAssign = input.assignments
            .filter(a => a.scouterId === sc.id && ordinal.has(a.matchKey))
            .sort((a, b) => ordinal.get(a.matchKey)!.ordinal - ordinal.get(b.matchKey)!.ordinal);
        let streak = 0, best = 0, missed = 0, done = 0, played = 0, upcoming = 0;
        for (const a of myAssign) {
            if (!ordinal.get(a.matchKey)!.played) { if (!reported.has(`${a.matchKey}:${a.station}`)) upcoming++; else { done++; streak++; } continue; }
            played++;
            if (reported.has(`${a.matchKey}:${a.station}`)) {
                done++; streak++;
                if (streak >= 2) xp += Math.min((streak - 1) * XP.streakStep, XP.streakCap);
            } else { missed++; streak = 0; }
            best = Math.max(best, streak);
        }
        best = Math.max(best, streak);
        const pits = input.pits.filter(p => p.scouterId === sc.id).length;
        xp += pits * XP.pit;
        const mySpr = sprBy.get(sc.id);
        const accuracy = accuracyFor(mySpr, input.sprScale);
        const accuracyXp = accuracy === null ? 0 : Math.round(mySpr!.alliances * XP.accuracyMax * accuracy / 100);
        xp += accuracyXp;
        const badges: BadgeId[] = [];
        if (mine.length >= 1) badges.push('first');
        if (mine.length >= 10) badges.push('ten');
        if (mine.length >= 25) badges.push('twentyfive');
        if (best >= 5) badges.push('streak5');
        if (best >= 10) badges.push('streak10');
        if (pits >= 5) badges.push('pitcrew');
        if (sharp.has(sc.id)) badges.push('sharp');
        if (played >= 8 && missed === 0) badges.push('reliable');
        return { scouterId: sc.id, name: sc.name, xp, accuracy, spr: mySpr?.spr ?? null, checked: mySpr?.alliances ?? 0, accuracyXp, level: levelFor(xp), reports: mine.length, pits, assignedPlayed: played, assignedDone: done, missed, streak, bestStreak: best, upcoming, badges, rank: 0 };
    });
    stats.sort((a, b) => b.xp - a.xp || (b.accuracy ?? -1) - (a.accuracy ?? -1) || b.reports - a.reports || a.name.localeCompare(b.name));
    stats.forEach((s, i) => { s.rank = i > 0 && stats[i - 1].xp === s.xp ? stats[i - 1].rank : i + 1; });
    return stats;
}
