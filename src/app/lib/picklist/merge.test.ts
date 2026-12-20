import { describe, expect, it } from 'vitest';
import { mergePicklist } from './merge';
import { BLACKLIST_ORDER, PICKED_ORDER, type PicklistInput, type PicklistRow } from './types';

// The three-way merge used when two people edit the same picklist (ported from ThunderPick).

const mk = (orders: Record<number, number>, extra: Record<number, Partial<PicklistRow>> = {}): PicklistRow[] =>
    Object.entries(orders).map(([t, o]) => ({ teamNumber: Number(t), picklistOrder: o, ...extra[Number(t)] } as PicklistRow));

const input = (data: PicklistRow[], over: Partial<PicklistInput> = {}): PicklistInput => ({
    name: 'p', data, sortOrder: 'Picklist Order', sortDirection: 'asc', computedColumns: [], ...over,
});

/** Available teams in merged picklist order. */
const order = (p: PicklistInput) => p.data.filter(r => r.picklistOrder < PICKED_ORDER).sort((a, b) => a.picklistOrder - b.picklistOrder).map(r => r.teamNumber);
const rowOf = (p: PicklistInput, t: number) => p.data.find(r => r.teamNumber === t)!;

// base order: 1 2 3 4 5 (team numbers)
const BASE = input(mk({ 1: 1, 2: 2, 3: 3, 4: 4, 5: 5 }));

describe('mergePicklist', () => {
    it('moves by both people are kept', () => {
        const mine = input(mk({ 5: 1, 1: 2, 2: 3, 3: 4, 4: 5 }));   // I moved 5 to the top
        const theirs = input(mk({ 1: 1, 2: 2, 4: 3, 5: 4, 3: 5 })); // they moved 3 to the bottom
        const m = mergePicklist(BASE, mine, theirs);
        expect(order(m)).toEqual([5, 1, 2, 4, 3]);
        expect(m.data.map(r => r.picklistOrder).sort()).toEqual([1, 2, 3, 4, 5]);
    });

    it('notes on different teams both survive; same cell: mine wins', () => {
        const mine = input(mk({ 1: 1, 2: 2, 3: 3, 4: 4, 5: 5 }, { 1: { notes: 'mine' }, 3: { notes: 'mine3' } }));
        const theirs = input(mk({ 1: 1, 2: 2, 3: 3, 4: 4, 5: 5 }, { 2: { notes: 'theirs' }, 3: { notes: 'theirs3' } }));
        const m = mergePicklist(BASE, mine, theirs);
        expect(rowOf(m, 1).notes).toBe('mine');
        expect(rowOf(m, 2).notes).toBe('theirs');
        expect(rowOf(m, 3).notes).toBe('mine3');
    });

    it('status changes: their pick and my blacklist both apply, order closes the gaps', () => {
        const mine = input(mk({ 1: 1, 2: 2, 3: 3, 5: 4, 4: BLACKLIST_ORDER }, { 4: { _prevPicklistOrder: 4 } }));
        const theirs = input(mk({ 2: 1, 3: 2, 4: 3, 5: 4, 1: PICKED_ORDER }, { 1: { _prevPicklistOrder: 1 } }));
        const m = mergePicklist(BASE, mine, theirs);
        expect(rowOf(m, 1).picklistOrder).toBe(PICKED_ORDER);
        expect(rowOf(m, 4).picklistOrder).toBe(BLACKLIST_ORDER);
        expect(rowOf(m, 4)._prevPicklistOrder).toBe(4);
        expect(order(m)).toEqual([2, 3, 5]);
    });

    it('a team I moved that they picked stays picked', () => {
        const mine = input(mk({ 3: 1, 1: 2, 2: 3, 4: 4, 5: 5 }));
        const theirs = input(mk({ 1: 1, 2: 2, 4: 3, 5: 4, 3: PICKED_ORDER }));
        const m = mergePicklist(BASE, mine, theirs);
        expect(rowOf(m, 3).picklistOrder).toBe(PICKED_ORDER);
        expect(order(m)).toEqual([1, 2, 4, 5]);
    });

    it('a team I returned to the picklist lands where I put it', () => {
        const base = input(mk({ 1: 1, 2: 2, 3: 3, 4: PICKED_ORDER }));
        const mine = input(mk({ 1: 1, 4: 2, 2: 3, 3: 4 }));
        const theirs = input(mk({ 2: 1, 1: 2, 3: 3, 4: PICKED_ORDER }));
        expect(order(mergePicklist(base, mine, theirs))).toEqual([2, 1, 4, 3]);
    });

    it('teams and columns added by either side are kept', () => {
        const col = { name: 'Score', formula: 'EPA * 2', type: 'numeric' as const };
        const mine = input(mk({ 1: 1, 2: 2, 3: 3, 4: 4, 5: 5 }), { computedColumns: [col] });
        const theirs = input(mk({ 1: 1, 2: 2, 3: 3, 4: 4, 5: 5, 6: 6 }));
        const m = mergePicklist(BASE, mine, theirs);
        expect(m.computedColumns).toEqual([col]);
        expect(order(m)).toEqual([1, 2, 3, 4, 5, 6]);
    });

    it('my sort change wins, otherwise theirs is kept', () => {
        const mine = input(BASE.data, { sortOrder: 'EPA', sortDirection: 'desc' });
        expect(mergePicklist(BASE, mine, input(BASE.data)).sortOrder).toBe('EPA');
        expect(mergePicklist(BASE, input(BASE.data), input(BASE.data, { sortOrder: 'Team' })).sortOrder).toBe('Team');
    });

    it('typed order numbers that leave duplicates keep the typed team in place', () => {
        const mine = input(mk({ 1: 1, 2: 2, 3: 3, 4: 1, 5: 5 }));   // I typed 1 for team 4
        const theirs = input(mk({ 1: 1, 2: 2, 3: 3, 4: 4, 5: 1 })); // they typed 1 for team 5
        expect(order(mergePicklist(BASE, mine, theirs))).toEqual([4, 5, 1, 2, 3]);
    });
});
