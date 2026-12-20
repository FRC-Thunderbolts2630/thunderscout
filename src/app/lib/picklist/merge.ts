import { ComputedColumn, PicklistRow, isAvailable, PicklistInput, statusOf } from './types';

// Three-way merge of a picklist, used when a teammate saved while we had unsaved edits.
// `base` is the copy both sides started from, `mine` has our edits, `theirs` is what is on
// the server now. Our changes are applied on top of theirs; where both changed the same
// thing, ours wins (it is the newer edit).

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/**
 * Available teams in picklist order. Typing an order number can leave two teams on the
 * same number; the one whose number was just changed (vs `base`) is the one meant to be
 * there, so it goes first.
 */
function orderedAvailable(rows: PicklistRow[], base: PicklistRow[]): number[] {
    const baseOrder = new Map(base.map(r => [r.teamNumber, r.picklistOrder]));
    const changed = (r: PicklistRow) => baseOrder.get(r.teamNumber) !== r.picklistOrder ? 0 : 1;
    return rows.filter(isAvailable)
        .sort((a, b) => a.picklistOrder - b.picklistOrder || changed(a) - changed(b))
        .map(r => r.teamNumber);
}

/** Indices (into `seq`) of one longest strictly increasing subsequence. */
function lisIndices(seq: number[]): Set<number> {
    const len: number[] = [];
    const prev: number[] = [];
    let bestEnd = -1;
    for (let i = 0; i < seq.length; i++) {
        len[i] = 1;
        prev[i] = -1;
        for (let j = 0; j < i; j++) {
            if (seq[j] < seq[i] && len[j] + 1 > len[i]) { len[i] = len[j] + 1; prev[i] = j; }
        }
        if (bestEnd === -1 || len[i] > len[bestEnd]) bestEnd = i;
    }
    const out = new Set<number>();
    for (let i = bestEnd; i !== -1; i = prev[i]) out.add(i);
    return out;
}

function mergeRows(base: PicklistRow[], mine: PicklistRow[], theirs: PicklistRow[]): PicklistRow[] {
    const baseBy = new Map(base.map(r => [r.teamNumber, r]));
    const mineBy = new Map(mine.map(r => [r.teamNumber, r]));
    const merged = new Map(theirs.map(r => [r.teamNumber, { ...r }]));

    // Teams we removed / added.
    for (const t of baseBy.keys()) if (!mineBy.has(t)) merged.delete(t);
    for (const [t, row] of mineBy) {
        if (!baseBy.has(t) && !merged.has(t)) merged.set(t, { ...row });
    }

    // Field edits (everything except the order, which is merged as a list below).
    // A status change (picked / blacklisted / returned) is our edit to picklistOrder.
    for (const [t, m] of mineBy) {
        const b = baseBy.get(t);
        const out = merged.get(t);
        if (!b || !out) continue;
        const keys = new Set([...Object.keys(b), ...Object.keys(m)]);
        for (const k of keys) {
            if (k === 'picklistOrder' || k === 'teamNumber') continue;
            if (!same(m[k], b[k])) {
                if (m[k] === undefined) delete out[k];
                else out[k] = m[k];
            }
        }
        if (statusOf(m) !== statusOf(b)) out.picklistOrder = m.picklistOrder;
    }

    // Order of the available teams: start from theirs and re-apply the teams we moved.
    const baseList = orderedAvailable(base, base);
    const mineList = orderedAvailable(mine, base);
    const basePos = new Map(baseList.map((t, i) => [t, i]));
    const inBase = mineList.filter(t => basePos.has(t));
    const kept = lisIndices(inBase.map(t => basePos.get(t)!));
    const unmoved = new Set(inBase.filter((_, i) => kept.has(i)));
    const moved = new Set(mineList.filter(t => !unmoved.has(t)));

    const isMergedAvailable = (t: number) => {
        const r = merged.get(t);
        return !!r && isAvailable(r);
    };
    // Theirs' order, minus the teams we moved; teams theirs doesn't list as available go last.
    const theirsList = orderedAvailable(theirs, base);
    const theirsPos = new Map(theirsList.map((t, i) => [t, i]));
    const result = [...merged.values()]
        .filter(r => isAvailable(r) && !moved.has(r.teamNumber))
        .sort((a, b) => (theirsPos.get(a.teamNumber) ?? Infinity) - (theirsPos.get(b.teamNumber) ?? Infinity))
        .map(r => r.teamNumber);

    for (let i = 0; i < mineList.length; i++) {
        const t = mineList[i];
        if (!moved.has(t) || !isMergedAvailable(t)) continue;
        let at = 0;
        for (let j = i - 1; j >= 0; j--) {
            const idx = result.indexOf(mineList[j]);
            if (idx !== -1) { at = idx + 1; break; }
        }
        result.splice(at, 0, t);
    }

    const rank = new Map(result.map((t, i) => [t, i + 1]));
    return [...merged.values()].map(r => rank.has(r.teamNumber) ? { ...r, picklistOrder: rank.get(r.teamNumber)! } : r);
}

function mergeColumns(base: ComputedColumn[], mine: ComputedColumn[], theirs: ComputedColumn[]): ComputedColumn[] {
    const baseBy = new Map(base.map(c => [c.name, c]));
    const mineBy = new Map(mine.map(c => [c.name, c]));
    let out = theirs.filter(c => !(baseBy.has(c.name) && !mineBy.has(c.name))); // we deleted it
    for (const c of mine) {
        const b = baseBy.get(c.name);
        if (b && same(b, c)) continue; // unchanged by us
        const i = out.findIndex(x => x.name === c.name);
        if (i === -1) out = [...out, c];
        else out = out.map((x, k) => k === i ? c : x);
    }
    return out;
}

export function mergePicklist(base: PicklistInput, mine: PicklistInput, theirs: PicklistInput): PicklistInput {
    const pick = <K extends keyof PicklistInput>(k: K) => same(mine[k], base[k]) ? theirs[k] : mine[k];
    return {
        name: pick('name'),
        data: mergeRows(base.data, mine.data, theirs.data),
        sortOrder: pick('sortOrder'),
        sortDirection: pick('sortDirection'),
        computedColumns: mergeColumns(base.computedColumns, mine.computedColumns, theirs.computedColumns),
    };
}
