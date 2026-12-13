import { describe, expect, it } from 'vitest';
import { parseSchedule } from './schedule-parser';

describe('parseSchedule', () => {
    it('parses quals and playoffs, skips headers and bad rows', () => {
        const text = ['match\tred1\tred2\tred3\tblue1\tblue2\tblue3', '1\t2630\t1690\t3339\t1577\t4590\t1574', 'Q2,frc2630,100,200,300,400,500,2026-03-13T10:15:00Z', 'SF1-1;1;2;3;4;5;6', 'F1\t1\t2\t3\t4\t5\t6', 'bad\tx'].join('\n');
        const { matches, skipped } = parseSchedule(text, 'manual-x');
        expect(matches.map(m => m.key)).toEqual(['manual-x_qm1', 'manual-x_qm2', 'manual-x_sf1m1', 'manual-x_f1']);
        expect(matches[0].redTeams).toEqual([2630, 1690, 3339]);
        expect(matches[1].scheduledTime).toBe('2026-03-13T10:15:00.000Z');
        expect(matches[2].setNumber).toBe(1);
        expect(skipped).toHaveLength(2);
    });
});
