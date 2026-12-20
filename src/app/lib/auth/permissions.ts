import type { Role } from '@/app/lib/types';

/*
 * The single source of truth for what each role may do. Routes (lib/routes.ts), API guards
 * (requireCap) and the navigation all read this map; never compare role names elsewhere.
 */
export type Cap =
    | 'scout'            // match + pit scouting, uploads, leaderboard
    | 'viewTeams'        // read-only team analytics, schedule, match previews
    | 'superScout'       // reserved for future super-scouter features
    | 'strategy'         // compare, drive team view
    | 'picklist'         // build and edit the event's picklists
    | 'manageScouting'   // users, availability, assignments, coverage, SPR, flags, QR scan
    | 'manageEvent';     // events, sync, demo, settings

const CAPS: Record<Role, readonly Cap[]> = {
    scouter: ['scout', 'viewTeams'],
    super_scouter: ['scout', 'viewTeams', 'superScout', 'picklist'],
    lead: ['scout', 'viewTeams', 'superScout', 'manageScouting'],
    strategy: ['scout', 'viewTeams', 'strategy', 'picklist'],
    admin: ['scout', 'viewTeams', 'superScout', 'strategy', 'picklist', 'manageScouting', 'manageEvent'],
};

export const can = (role: Role | undefined | null, cap: Cap): boolean => !!role && CAPS[role].includes(cap);

/** Staff roles get longer PINs and shorter sessions. */
export const isStaff = (role: Role) => role === 'lead' || role === 'strategy' || role === 'admin';

/** Roles that get match assignments (the user's decision: scouters only; super scouters have their own job). */
export const scoutsMatches = (role: Role) => role === 'scouter';

/**
 * Lead and admin manage users alike, with one safeguard: only an admin may touch an admin
 * account or hand out the admin role (so a lead can never lock the admin out or self-promote).
 */
export function canManageUser(actor: Role, target: Role | null, newRole?: Role): boolean {
    if (!can(actor, 'manageScouting')) return false;
    if (actor === 'admin') return true;
    return target !== 'admin' && newRole !== 'admin';
}
