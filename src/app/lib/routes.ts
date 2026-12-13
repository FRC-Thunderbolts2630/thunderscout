import type { ComponentType } from 'react';
import {
    HomeIcon, ClipboardDocumentCheckIcon, WrenchScrewdriverIcon, CloudArrowUpIcon, UsersIcon, CalendarDaysIcon,
    ScaleIcon, ListBulletIcon, TrophyIcon, Cog6ToothIcon, ShieldCheckIcon, FlagIcon, ArrowDownTrayIcon, TruckIcon, QrCodeIcon,
    UserGroupIcon, TableCellsIcon, ChartBarIcon, AdjustmentsHorizontalIcon,
} from '@heroicons/react/24/outline';
import {
    HomeIcon as HomeSolid, ClipboardDocumentCheckIcon as ClipboardSolid, WrenchScrewdriverIcon as WrenchSolid,
    CloudArrowUpIcon as CloudSolid, UsersIcon as UsersSolid, CalendarDaysIcon as CalendarSolid, ShieldCheckIcon as ShieldSolid,
    ListBulletIcon as ListSolid,
} from '@heroicons/react/24/solid';
import type { Role } from './types';

export type RouteGroup = 'scout' | 'analyze' | 'picklist' | 'admin' | 'system';

export type AppRoute = {
    path: string;
    label: string;
    icon: ComponentType<{ className?: string }>;
    activeIcon?: ComponentType<{ className?: string }>;
    group: RouteGroup;
    /** Minimum role. */
    role: Role;
    /** Which phone tab bar shows it. */
    phoneTab?: 'scouter' | 'admin' | 'both';
};

/** Single source of truth for navigation and role gating. */
export const ROUTES: readonly AppRoute[] = [
    { path: '/', label: 'Home', icon: HomeIcon, activeIcon: HomeSolid, group: 'scout', role: 'scouter', phoneTab: 'both' },
    { path: '/scout', label: 'Match scouting', icon: ClipboardDocumentCheckIcon, activeIcon: ClipboardSolid, group: 'scout', role: 'scouter', phoneTab: 'scouter' },
    { path: '/pit', label: 'Pit scouting', icon: WrenchScrewdriverIcon, activeIcon: WrenchSolid, group: 'scout', role: 'scouter', phoneTab: 'scouter' },
    { path: '/leaderboard', label: 'Leaderboard', icon: TrophyIcon, group: 'scout', role: 'scouter' },
    { path: '/uploads', label: 'Pending uploads', icon: CloudArrowUpIcon, activeIcon: CloudSolid, group: 'scout', role: 'scouter', phoneTab: 'scouter' },

    { path: '/teams', label: 'Teams', icon: UsersIcon, activeIcon: UsersSolid, group: 'analyze', role: 'admin', phoneTab: 'admin' },
    { path: '/matches', label: 'Matches', icon: CalendarDaysIcon, activeIcon: CalendarSolid, group: 'analyze', role: 'admin', phoneTab: 'admin' },
    { path: '/drive-team', label: 'Drive team', icon: TruckIcon, group: 'analyze', role: 'admin' },
    { path: '/compare', label: 'Compare', icon: ScaleIcon, group: 'analyze', role: 'admin' },

    { path: '/picklist', label: 'Picklist', icon: ListBulletIcon, activeIcon: ListSolid, group: 'picklist', role: 'admin' },

    { path: '/admin', label: 'Admin', icon: ShieldCheckIcon, activeIcon: ShieldSolid, group: 'admin', role: 'admin', phoneTab: 'admin' },
    { path: '/admin/event', label: 'Event', icon: CalendarDaysIcon, group: 'admin', role: 'admin' },
    { path: '/admin/scouters', label: 'Scouters', icon: UserGroupIcon, group: 'admin', role: 'admin' },
    { path: '/admin/assignments', label: 'Assignments', icon: TableCellsIcon, group: 'admin', role: 'admin' },
    { path: '/admin/coverage', label: 'Coverage', icon: ChartBarIcon, group: 'admin', role: 'admin' },
    { path: '/admin/spr', label: 'SPR', icon: AdjustmentsHorizontalIcon, group: 'admin', role: 'admin' },
    { path: '/admin/flags', label: 'Flags', icon: FlagIcon, group: 'admin', role: 'admin' },
    { path: '/admin/scan', label: 'Scan QR', icon: QrCodeIcon, group: 'admin', role: 'admin' },
    { path: '/admin/export', label: 'Export', icon: ArrowDownTrayIcon, group: 'admin', role: 'admin' },

    { path: '/settings', label: 'Settings', icon: Cog6ToothIcon, group: 'system', role: 'scouter' },
];

export const GROUP_LABELS: Record<RouteGroup, string> = {
    scout: 'Scout',
    analyze: 'Analyze',
    picklist: 'Picklist',
    admin: 'Admin',
    system: '',
};

/** Paths (prefixes) that require the admin role. Used by middleware and the shell. */
export const ADMIN_PATH_PREFIXES = ['/admin', '/teams', '/matches', '/drive-team', '/compare', '/picklist', '/api/admin', '/api/export', '/api/analytics'] as const;

export const requiresAdmin = (pathname: string) =>
    ADMIN_PATH_PREFIXES.some(p => pathname === p || pathname.startsWith(p + '/'));

export const isActivePath = (pathname: string, path: string) =>
    path === '/' ? pathname === '/' : pathname === path || pathname.startsWith(path + '/');
