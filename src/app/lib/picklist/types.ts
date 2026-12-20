/*
 * One row of the picklist table. What is saved is only the team's decisions: its order, picked /
 * blacklisted (status codes below) and note values (text columns, stored under `fieldKey(name)`).
 * Metric and formula values are added in the browser from the live analytics (see rows.ts) and are
 * removed again before saving, so a picklist never holds stale numbers.
 */
export type PicklistRow = {
    teamNumber: number;
    picklistOrder: number;
    // Picklist order a team had before it was blacklisted (picklistOrder = 999),
    // so un-blacklisting can restore it.
    _prevPicklistOrder?: number;
    [key: string]: number | string | undefined;
};

export const BLACKLIST_ORDER = 999;
// Teams already chosen by an alliance during selection. Like blacklisted teams they
// leave the picklist (and keep _prevPicklistOrder so they can return to it).
export const PICKED_ORDER = 998;

export type TeamStatus = 'available' | 'picked' | 'blacklisted';
export const isBlacklisted = (r: { picklistOrder: number }) => r.picklistOrder === BLACKLIST_ORDER;
export const isPicked = (r: { picklistOrder: number }) => r.picklistOrder === PICKED_ORDER;
/** Still in the picklist: neither picked nor blacklisted. */
export const isAvailable = (r: { picklistOrder: number }) => !isBlacklisted(r) && !isPicked(r);
export const statusOf = (r: { picklistOrder: number }): TeamStatus =>
    isBlacklisted(r) ? 'blacklisted' : isPicked(r) ? 'picked' : 'available';

export type ColumnType = 'numeric' | 'boolean' | 'text';

export interface ComputedColumn {
    name: string;
    formula: string;
    type: ColumnType;
    isBlacklist?: boolean; // boolean columns only: auto-blacklist teams matching the condition
}

export type SortDirection = 'asc' | 'desc';

/** A picklist as the API returns it. Lists belong to one event. */
export interface SavedPicklist {
    id: string;
    eventId: number;
    name: string;
    data: PicklistRow[];
    sortOrder: string;
    sortDirection: SortDirection;
    computedColumns: ComputedColumn[];
    version: number;
    updatedAt: string;
    updatedByName: string | null;
}

/** Lightweight row for the list of picklists (no table data). */
export interface PicklistSummary {
    id: string;
    name: string;
    teamCount: number;
    updatedAt: string;
    updatedByName: string | null;
}

/** Body for creating or updating a picklist. */
export interface PicklistInput {
    name: string;
    data: PicklistRow[];
    sortOrder: string;
    sortDirection: SortDirection;
    computedColumns: ComputedColumn[];
}
