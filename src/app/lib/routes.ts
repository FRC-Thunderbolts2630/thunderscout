import type { ComponentType } from 'react';
import {
    HomeIcon, ClipboardDocumentCheckIcon, WrenchScrewdriverIcon, CloudArrowUpIcon, UsersIcon, CalendarDaysIcon,
    ScaleIcon, ListBulletIcon, TrophyIcon, Cog6ToothIcon, ShieldCheckIcon, FlagIcon, ArrowDownTrayIcon, TruckIcon, QrCodeIcon,
    UserGroupIcon, TableCellsIcon, ChartBarIcon, AdjustmentsHorizontalIcon, SignalIcon,
} from '@heroicons/react/24/outline';
import {
    HomeIcon as HomeSolid, ClipboardDocumentCheckIcon as ClipboardSolid, WrenchScrewdriverIcon as WrenchSolid,
    UsersIcon as UsersSolid, CalendarDaysIcon as CalendarSolid, ShieldCheckIcon as ShieldSolid,
    ListBulletIcon as ListSolid, TrophyIcon as TrophySolid, TableCellsIcon as TableSolid, ChartBarIcon as ChartSolid, UserGroupIcon as GroupSolid,
} from '@heroicons/react/24/solid';
import type { Role } from './types';
import { can, type Cap } from './auth/permissions';

export type RouteGroup = 'scout' | 'analyze' | 'picklist' | 'admin' | 'system';

export type AppRoute = {
    path: string;
    label: string;
    icon: ComponentType<{ className?: string }>;
    activeIcon?: ComponentType<{ className?: string }>;
    group: RouteGroup;
    /** Capability needed to open the page (see lib/auth/permissions.ts). */
    cap: Cap;
};

/** Single source of truth for navigation and page gating. */
export const ROUTES: readonly AppRoute[] = [
    { path: '/', label: 'Home', icon: HomeIcon, activeIcon: HomeSolid, group: 'scout', cap: 'scout' },
    { path: '/scout', label: 'Match scouting', icon: ClipboardDocumentCheckIcon, activeIcon: ClipboardSolid, group: 'scout', cap: 'scout' },
    { path: '/pit', label: 'Pit scouting', icon: WrenchScrewdriverIcon, activeIcon: WrenchSolid, group: 'scout', cap: 'scout' },
    { path: '/leaderboard', label: 'Leaderboard', icon: TrophyIcon, activeIcon: TrophySolid, group: 'scout', cap: 'scout' },
    { path: '/uploads', label: 'Pending uploads', icon: CloudArrowUpIcon, group: 'scout', cap: 'scout' },

    { path: '/teams', label: 'Teams', icon: UsersIcon, activeIcon: UsersSolid, group: 'analyze', cap: 'viewTeams' },
    { path: '/matches', label: 'Matches', icon: CalendarDaysIcon, activeIcon: CalendarSolid, group: 'analyze', cap: 'viewTeams' },
    { path: '/drive-team', label: 'Drive team', icon: TruckIcon, group: 'analyze', cap: 'strategy' },
    { path: '/compare', label: 'Compare', icon: ScaleIcon, group: 'analyze', cap: 'strategy' },
    { path: '/admin/export', label: 'Export', icon: ArrowDownTrayIcon, group: 'analyze', cap: 'strategy' },

    { path: '/picklist', label: 'Picklist', icon: ListBulletIcon, activeIcon: ListSolid, group: 'picklist', cap: 'strategy' },

    { path: '/admin', label: 'Manage', icon: ShieldCheckIcon, activeIcon: ShieldSolid, group: 'admin', cap: 'manageScouting' },
    { path: '/admin/board', label: 'Scouting board', icon: SignalIcon, group: 'admin', cap: 'manageScouting' },
    { path: '/admin/scouters', label: 'Users', icon: UserGroupIcon, activeIcon: GroupSolid, group: 'admin', cap: 'manageScouting' },
    { path: '/admin/assignments', label: 'Assignments', icon: TableCellsIcon, activeIcon: TableSolid, group: 'admin', cap: 'manageScouting' },
    { path: '/admin/coverage', label: 'Coverage', icon: ChartBarIcon, activeIcon: ChartSolid, group: 'admin', cap: 'manageScouting' },
    { path: '/admin/spr', label: 'SPR', icon: AdjustmentsHorizontalIcon, group: 'admin', cap: 'manageScouting' },
    { path: '/admin/flags', label: 'Flags', icon: FlagIcon, group: 'admin', cap: 'manageScouting' },
    { path: '/admin/scan', label: 'Scan QR', icon: QrCodeIcon, group: 'admin', cap: 'manageScouting' },
    { path: '/admin/event', label: 'Event', icon: CalendarDaysIcon, group: 'admin', cap: 'manageEvent' },

    { path: '/settings', label: 'Settings', icon: Cog6ToothIcon, group: 'system', cap: 'scout' },
];

export const GROUP_LABELS: Record<RouteGroup, string> = { scout: 'Scout', analyze: 'Analyze', picklist: 'Picklist', admin: 'Manage', system: '' };

/** Phone tab bar per role (first four; everything else is under More). */
const TABS: Record<Role, readonly string[]> = {
    scouter: ['/', '/scout', '/pit', '/leaderboard'],
    super_scouter: ['/', '/scout', '/pit', '/leaderboard'],
    strategy: ['/', '/teams', '/matches', '/picklist'],
    lead: ['/', '/admin/assignments', '/admin/coverage', '/admin/scouters'],
    admin: ['/', '/teams', '/matches', '/admin'],
};
export const tabsFor = (role: Role): AppRoute[] => TABS[role].map(p => ROUTES.find(r => r.path === p)!).filter(Boolean);
export const routesFor = (role: Role): AppRoute[] => ROUTES.filter(r => can(role, r.cap));
/** Home is the next-match view for strategy and admin. */
export const homeLabel = (role: Role) => (can(role, 'strategy') ? 'Next match' : 'Home');

/** API prefixes and the capability they need (longest prefix wins). Pages use ROUTES. */
const API_CAPS: readonly [string, Cap][] = [
    ['/api/admin/events', 'manageEvent'], ['/api/admin/sync', 'manageEvent'], ['/api/admin/settings', 'manageEvent'],
    ['/api/admin', 'manageScouting'], ['/api/export', 'strategy'],
];
const matches = (pathname: string, prefix: string) => pathname === prefix || pathname.startsWith(prefix + '/');

/** Capability a path needs, or null when any signed-in user may open it. */
export function requiredCap(pathname: string): Cap | null {
    const table: readonly [string, Cap][] = pathname.startsWith('/api/') ? API_CAPS : ROUTES.filter(r => r.path !== '/').map(r => [r.path, r.cap] as [string, Cap]);
    let best: [string, Cap] | null = null;
    for (const row of table) if (matches(pathname, row[0]) && (!best || row[0].length > best[0].length)) best = row;
    return best ? best[1] : null;
}

export const isActivePath = (pathname: string, path: string) =>
    path === '/' ? pathname === '/' : pathname === path || pathname.startsWith(path + '/');

/*
 * Scouting forms live on static shell pages with the slot in the query string, so one cached page
 * serves every match and team with no signal (see src/app/sw.ts and lib/offline/warm-cache.ts).
 */
export const SLOT_PATH = '/scout/slot';
export const PIT_TEAM_PATH = '/pit/team';
export const slotHref = (matchKey: string, station: string) => `${SLOT_PATH}?m=${encodeURIComponent(matchKey)}&s=${encodeURIComponent(station)}`;
export const pitHref = (team: number) => `${PIT_TEAM_PATH}?t=${team}`;
