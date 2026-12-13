import type { CompLevel } from '@/app/lib/types';

export type ParsedMatch = { key: string; compLevel: CompLevel; setNumber: number; matchNumber: number; redTeams: number[]; blueTeams: number[]; scheduledTime: string | null };

/**
 * Parse a pasted schedule: one match per line, tab/comma/semicolon separated:
 *   match, red1, red2, red3, blue1, blue2, blue3[, time]
 * `match` is a number (qualification) or a label like Q12, SF2-1, F1.
 * A header line is skipped automatically.
 */
export function parseSchedule(text: string, eventKey: string): { matches: ParsedMatch[]; skipped: string[] } {
    const lines = text.replace(/\r\n?/g, '\n').split('\n').map(l => l.trim()).filter(Boolean);
    const matches: ParsedMatch[] = [];
    const skipped: string[] = [];
    const seen = new Set<string>();
    for (const line of lines) {
        const cells = line.split(/\t|;|,/).map(c => c.trim());
        if (cells.length < 7) { skipped.push(line); continue; }
        const label = cells[0].toUpperCase();
        let compLevel: CompLevel = 'qm', setNumber = 1, matchNumber = Number(label);
        const m = /^(Q|QM|QF|SF|EF|F)\s*(\d+)(?:-(\d+))?$/.exec(label);
        if (m) {
            compLevel = (m[1] === 'Q' || m[1] === 'QM') ? 'qm' : (m[1].toLowerCase() as CompLevel);
            if (compLevel === 'qm' || compLevel === 'f') { matchNumber = Number(m[2]); setNumber = compLevel === 'f' ? 1 : 1; }
            else { setNumber = Number(m[2]); matchNumber = Number(m[3] ?? 1); }
        } else if (!Number.isInteger(matchNumber)) { skipped.push(line); continue; }
        const teams = cells.slice(1, 7).map(c => Number(c.replace(/^frc/i, '')));
        if (teams.some(t => !Number.isInteger(t) || t <= 0)) { skipped.push(line); continue; }
        const key = `${eventKey}_${compLevel}${compLevel === 'qm' || compLevel === 'f' ? '' : setNumber + 'm'}${matchNumber}`;
        if (seen.has(key)) { skipped.push(line); continue; }
        seen.add(key);
        let scheduledTime: string | null = null;
        if (cells[7]) { const d = new Date(cells[7]); if (!Number.isNaN(d.getTime())) scheduledTime = d.toISOString(); }
        matches.push({ key, compLevel, setNumber, matchNumber, redTeams: teams.slice(0, 3), blueTeams: teams.slice(3, 6), scheduledTime });
    }
    return { matches, skipped };
}
