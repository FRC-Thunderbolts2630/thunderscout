'use client';

import clsx from 'clsx';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { EllipsisHorizontalIcon } from '@heroicons/react/24/outline';
import { ROUTES, isActivePath } from '@/app/lib/routes';
import { useSession } from '@/app/lib/auth/use-session';
import { MenuSurface, type MenuItem } from '@/app/ui/primitives/menu';
import { useRouter } from 'next/navigation';

export function BottomTabBar({ pendingCount, onLocked }: { pendingCount: number; onLocked: () => void }) {
    const pathname = usePathname();
    const router = useRouter();
    const { session } = useSession();
    const isAdmin = session?.role === 'admin';
    const [more, setMore] = useState(false);

    const tabs = ROUTES.filter(r => r.phoneTab === 'both' || r.phoneTab === (isAdmin ? 'admin' : 'scouter')).slice(0, 4);
    const rest: MenuItem[] = ROUTES.filter(r => !tabs.includes(r) && r.group !== 'system' && (r.group !== 'admin' || r.path === '/admin'))
        .map(r => ({
            label: r.label,
            icon: r.icon,
            hint: r.role === 'admin' && !isAdmin ? 'admin' : undefined,
            onSelect: () => (r.role === 'admin' && !isAdmin ? onLocked() : router.push(r.path)),
        }));
    rest.push({ type: 'separator' });
    rest.push({ label: 'Settings', icon: ROUTES.find(r => r.path === '/settings')!.icon, onSelect: () => router.push('/settings') });

    return (
        <nav className="sm:hidden fixed inset-x-0 bottom-0 z-40 pb-safe bg-bg/90 backdrop-blur-md border-t border-line/[0.07]" aria-label="Main">
            <div className="flex items-stretch h-14">
                {tabs.map(r => {
                    const active = isActivePath(pathname, r.path);
                    const Icon = active && r.activeIcon ? r.activeIcon : r.icon;
                    return (
                        <Link key={r.path} href={r.path} aria-current={active ? 'page' : undefined}
                            className={clsx('focus-ring relative flex-1 min-w-[56px] flex flex-col items-center justify-center gap-0.5 rounded-lg text-[11px] font-medium', active ? 'text-brand' : 'text-fg-muted')}>
                            <Icon className="w-6 h-6" aria-hidden="true" />
                            <span>{r.label.split(' ')[0]}</span>
                            {r.path === '/uploads' && pendingCount > 0 && (
                                <span className="absolute top-1.5 right-[calc(50%-18px)] min-w-[16px] h-4 px-1 rounded-full bg-warn text-on-brand text-[10px] font-bold flex items-center justify-center">{pendingCount}</span>
                            )}
                        </Link>
                    );
                })}
                <button type="button" onClick={() => setMore(true)} aria-haspopup="menu" aria-expanded={more}
                    className="focus-ring flex-1 min-w-[56px] flex flex-col items-center justify-center gap-0.5 rounded-lg text-[11px] font-medium text-fg-muted">
                    <EllipsisHorizontalIcon className="w-6 h-6" aria-hidden="true" />
                    <span>More</span>
                </button>
            </div>
            <MenuSurface open={more} onClose={() => setMore(false)} anchor={null} items={rest} label="More pages" title="More" />
        </nav>
    );
}
