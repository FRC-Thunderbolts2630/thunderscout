'use client';

import clsx from 'clsx';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState } from 'react';
import { EllipsisHorizontalIcon } from '@heroicons/react/24/outline';
import { homeLabel, isActivePath, routesFor, tabsFor } from '@/app/lib/routes';
import { useSession } from '@/app/lib/auth/use-session';
import { MenuSurface, type MenuItem } from '@/app/ui/primitives/menu';

const SHORT: Record<string, string> = { '/scout': 'Match', '/pit': 'Pit', '/leaderboard': 'Board', '/admin/assignments': 'Assign', '/admin/coverage': 'Coverage', '/admin/scouters': 'Users', '/admin': 'Manage' };

export function BottomTabBar({ pendingCount }: { pendingCount: number }) {
    const pathname = usePathname();
    const router = useRouter();
    const { session } = useSession();
    const role = session?.role ?? 'scouter';
    const [more, setMore] = useState(false);
    const tabs = tabsFor(role);
    const rest: MenuItem[] = routesFor(role).filter(r => !tabs.includes(r)).map(r => ({
        label: r.label, icon: r.icon, hint: r.path === '/uploads' && pendingCount > 0 ? String(pendingCount) : undefined, onSelect: () => router.push(r.path),
    }));
    return (
        <nav className="sm:hidden fixed inset-x-0 bottom-0 z-40 pb-safe bg-bg/90 backdrop-blur-md border-t border-line/[0.07]" aria-label="Main">
            <div className="flex items-stretch h-14">
                {tabs.map(r => {
                    const active = isActivePath(pathname, r.path) && !(r.path === '/admin' && pathname !== '/admin' && tabs.some(o => o !== r && isActivePath(pathname, o.path)));
                    const Icon = active && r.activeIcon ? r.activeIcon : r.icon;
                    const label = r.path === '/' ? (homeLabel(role) === 'Home' ? 'Home' : 'Next') : SHORT[r.path] ?? r.label;
                    return (
                        <Link key={r.path} href={r.path} aria-current={active ? 'page' : undefined} aria-label={r.path === '/' ? homeLabel(role) : r.label}
                            className={clsx('focus-ring relative flex-1 min-w-[56px] flex flex-col items-center justify-center gap-0.5 rounded-lg text-[11px] font-medium', active ? 'text-brand' : 'text-fg-muted')}>
                            <Icon className="w-6 h-6" aria-hidden="true" />
                            <span>{label}</span>
                        </Link>
                    );
                })}
                <button type="button" onClick={() => setMore(true)} aria-haspopup="menu" aria-expanded={more}
                    className="focus-ring relative flex-1 min-w-[56px] flex flex-col items-center justify-center gap-0.5 rounded-lg text-[11px] font-medium text-fg-muted">
                    <EllipsisHorizontalIcon className="w-6 h-6" aria-hidden="true" />
                    <span>More</span>
                    {pendingCount > 0 && <span className="absolute top-1.5 right-[calc(50%-18px)] min-w-[16px] h-4 px-1 rounded-full bg-warn text-on-brand text-[10px] font-bold flex items-center justify-center">{pendingCount}</span>}
                </button>
            </div>
            <MenuSurface open={more} onClose={() => setMore(false)} anchor={null} items={rest} label="More pages" title="More" />
        </nav>
    );
}
