import { describe, expect, it } from 'vitest';
import { planUsernames, slugUsername, suggestUsername } from './usernames';

describe('usernames', () => {
    it('slugs names: lowercase, spaces to dots, accents dropped, other characters removed', () => {
        expect(slugUsername('Noa Levi')).toBe('noa.levi');
        expect(slugUsername('  José  Ángel ')).toBe('jose.angel');
        expect(slugUsername("O'Brien-Smith")).toBe('obrien-smith');
        expect(slugUsername('__qa__ Alpha')).toBe('__qa__.alpha');   // leading underscores are allowed, only dots are trimmed
        expect(slugUsername('נועה')).toBe('user');
        expect(slugUsername('a'.repeat(50))).toHaveLength(32);
    });

    it('adds .2, .3 when a username is taken (case-insensitive)', () => {
        expect(suggestUsername('Noa Levi', new Set(['Noa.Levi']))).toBe('noa.levi.2');
        expect(suggestUsername('Noa Levi', new Set(['noa.levi', 'noa.levi.2']))).toBe('noa.levi.3');
        expect(suggestUsername('x'.repeat(40), new Set(['x'.repeat(32)]))).toBe('x'.repeat(30) + '.2');
    });

    it('plans a pasted list: skips blank lines, unique within the list and against existing users', () => {
        const plan = planUsernames(['Noa Levi', '', '  Omer   Cohen ', 'Noa Levi'], new Set(['omer.cohen']));
        expect(plan).toEqual([
            { name: 'Noa Levi', username: 'noa.levi' },
            { name: 'Omer Cohen', username: 'omer.cohen.2' },
            { name: 'Noa Levi', username: 'noa.levi.2' },
        ]);
    });
});
