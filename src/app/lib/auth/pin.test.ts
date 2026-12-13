import { describe, expect, it, vi } from 'vitest';
vi.mock('server-only', () => ({}));
import { hashPin, pinProblem, verifyPin } from './pin';
import { can, canManageUser, scoutsMatches } from './permissions';

describe('PIN', () => {
    it('hashes with a salt and verifies', () => {
        const a = hashPin('4821'), b = hashPin('4821');
        expect(a).not.toBe(b);
        expect(verifyPin('4821', a)).toBe(true);
        expect(verifyPin('4822', a)).toBe(false);
        expect(verifyPin('4821', null)).toBe(false);
        expect(verifyPin('4821', 'garbage')).toBe(false);
    });
    it('strength depends on the role', () => {
        expect(pinProblem('4821', 'scouter')).toBeNull();
        expect(pinProblem('4821', 'lead')).toMatch(/6 digits/);
        expect(pinProblem('482193', 'admin')).toBeNull();
        expect(pinProblem('12a4', 'scouter')).toMatch(/digits only/);
        expect(pinProblem('1111', 'scouter')).toMatch(/repeat/);
    });
});

describe('permissions', () => {
    it('capabilities per role', () => {
        expect(can('scouter', 'viewTeams')).toBe(true);
        expect(can('scouter', 'strategy')).toBe(false);
        expect(can('super_scouter', 'superScout')).toBe(true);
        expect(can('strategy', 'strategy')).toBe(true);
        expect(can('strategy', 'manageScouting')).toBe(false);
        expect(can('lead', 'manageScouting')).toBe(true);
        expect(can('lead', 'manageEvent')).toBe(false);
        expect(can('lead', 'strategy')).toBe(false);
        expect(can('admin', 'manageEvent')).toBe(true);
        expect(can(undefined, 'scout')).toBe(false);
    });
    it('lead manages users like an admin, except admin accounts', () => {
        expect(canManageUser('lead', 'scouter', 'lead')).toBe(true);
        expect(canManageUser('lead', null, 'strategy')).toBe(true);
        expect(canManageUser('lead', 'admin')).toBe(false);
        expect(canManageUser('lead', 'scouter', 'admin')).toBe(false);
        expect(canManageUser('admin', 'admin', 'scouter')).toBe(true);
        expect(canManageUser('strategy', 'scouter')).toBe(false);
    });
    it('only scouters and super scouters are auto-assigned', () => {
        expect(['scouter', 'super_scouter', 'lead', 'strategy', 'admin'].filter(r => scoutsMatches(r as never))).toEqual(['scouter', 'super_scouter']);
    });
});
