import { readFileSync } from 'node:fs';
import path from 'node:path';
import { parseEventPage, readTable, Match13FormatError } from './match13-parse';

const html = readFileSync(path.join(__dirname, '__fixtures__/match13-2026isios.html'), 'utf-8');

describe('match13 event page parser', () => {
    it('reads every team at the event', () => {
        const byTeam = parseEventPage(html);
        expect(Object.keys(byTeam).length).toBeGreaterThanOrEqual(30);
        expect(byTeam[1690]).toBeDefined();
    });

    it('takes xP from xpEnd, matching the number on the team page (2630 @ 2026isios = 289.3)', () => {
        const t = parseEventPage(html)[2630];
        expect(t.xp).toBeCloseTo(289.33, 2);
        expect(t.xp_auto).toBeCloseTo(66.78, 2);
        expect(t.xp_teleop).toBeCloseTo(222.48, 2);
        expect((t.xp_auto as number) + (t.xp_teleop as number) + (t.xp_endgame as number)).toBeCloseTo(t.xp as number, 1);
        expect(t.xp_mean).toBeCloseTo(264.05, 2);
        expect(t.teamName).toBe('Thunderbolts');
        expect(t.rank).toBe(2);
        expect((t.playoff as { result: string }).result).toBe('finalist');
        expect((t.models as { epa: { total: number } }).epa.total).toBeCloseTo(255.14, 2);
        expect(typeof t.season_xp).toBe('number');
    });

    it('decodes seroval literals: booleans, back-refs, escapes, empty strings', () => {
        const page = `x:$R[1]={cols:$R[2]=["a","b.c","d","e"],rows:$R[3]=[$R[4]=[!0,"\\x3Cb\\u00e9",$R[5]=[1,2],""],$R[6]=[!1,'q',$R[5],-1.5e2]]}`;
        const rows = readTable(page, 'x')!;
        expect(rows[0]).toEqual({ a: true, b: { c: '<bé' }, d: [1, 2] });
        expect(rows[1]).toEqual({ a: false, b: { c: 'q' }, d: [1, 2], e: -150 });
    });

    it('fails loudly when the page no longer has the table', () => {
        expect(() => parseEventPage('<html>nothing here</html>')).toThrow(Match13FormatError);
        expect(() => readTable('teamEvents:$R[1]={cols:$R[2]=[@]}', 'teamEvents')).toThrow(Match13FormatError);
    });
});
