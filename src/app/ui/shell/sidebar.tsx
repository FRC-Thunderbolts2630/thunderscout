'use client';

import clsx from 'clsx';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { LockClosedIcon } from '@heroicons/react/24/outline';
import { GROUP_LABELS, ROUTES, isActivePath, type RouteGroup } from '@/app/lib/routes';
import { LogoMark, Wordmark } from '@/app/ui/primitives/logo';
import { useSession } from '@/app/lib/auth/use-session';
import { Tag } from '@/app/ui/primitives/pill';

const ORDER: RouteGroup[] = ['scout', 'analyze', 'picklist', 'admin'];

export function Sidebar({ pendingCount, onLocked }: { pendingCount: number; onLocked: () => void }) {
    const pathname = usePathname();
    const { session } = useSession();
    const isAdmin = session?.role === 'admin';
    return (
        <aside className="hidden sm:flex flex-col w-16 lg:w-60 shrink-0 h-dvh sticky top-0 bg-surface/40 border-r border-line/[0.07]">
            <Link href="/" className="focus-ring flex items-center gap-2.5 h-14 px-4 lg:px-5 border-b border-line/[0.07] rounded-none">
                <LogoMark className="w-8 h-8" />
                <Wordmark className="hidden lg:inline text-lg" />
            </Link>
            <nav className="flex-1 overflow-y-auto no-scrollbar py-3 px-2 lg:px-3" aria-label="Main">
                {ORDER.map(group => {
                    const items = ROUTES.filter(r => r.group === group && (group !== 'admin' || r.path === '/admin' || isAdmin));
                    if (items.length === 0) return null;
                    return (
                        <div key={group} className="mb-3">
                            <div className="hidden lg:block px-3 pt-2 pb-1.5 text-xs font-semibold uppercase tracking-wide text-fg-subtle">{GROUP_LABELS[group]}</div>
                            {items.map(r => {
                                const locked = r.role === 'admin' && !isAdmin;
                                const active = isActivePath(pathname, r.path) && !(r.path === '/admin' && pathname !== '/admin' && items.some(o => o !== r && isActivePath(pathname, o.path)));
                                const Icon = active && r.activeIcon ? r.activeIcon : r.icon;
                                const cls = clsx(
                                    'focus-ring flex items-center gap-3 h-10 lg:h-9 rounded-lg px-3 text-sm transition-colors cursor-pointer w-full',
                                    active ? 'bg-brand/10 text-brand font-semibold' : 'text-fg-muted hover:text-fg hover:bg-surface-3'
                                );
                                if (locked) {
                                    return (
                                        <button key={r.path} type="button" onClick={onLocked} className={cls} title={`${r.label} (admin)`}>
                                            <Icon className="w-5 h-5 shrink-0" aria-hidden="true" />
                                            <span className="hidden lg:inline flex-1 text-left truncate">{r.label}</span>
                                            <LockClosedIcon className="hidden lg:inline w-3.5 h-3.5 text-fg-subtle" aria-hidden="true" />
                                        </button>
                                    );
                                }
                                return (
                                    <Link key={r.path} href={r.path} className={cls} aria-current={active ? 'page' : undefined} title={r.label}>
                                        <Icon className="w-5 h-5 shrink-0" aria-hidden="true" />
                                        <span className="hidden lg:inline flex-1 truncate">{r.label}</span>
                                        {r.path === '/uploads' && pendingCount > 0 && <Tag tone="warn">{pendingCount}</Tag>}
                                    </Link>
                                );
                            })}
                        </div>
                    );
                })}
            </nav>
            <div className="border-t border-line/[0.07] p-2 lg:p-3">
                <Link href="/settings" className={clsx('focus-ring flex items-center gap-3 h-10 rounded-lg px-3 text-sm hover:bg-surface-3 transition-colors', isActivePath(pathname, '/settings') ? 'text-brand bg-brand/10' : 'text-fg-muted hover:text-fg')}>
                    <span className="flex w-7 h-7 items-center justify-center rounded-full bg-surface-3 text-xs font-bold text-fg uppercase shrink-0">{session?.name?.slice(0, 1) ?? '?'}</span>
                    <span className="hidden lg:flex flex-col min-w-0 leading-tight">
                        <span className="truncate text-fg font-medium">{session?.name ?? 'Signed out'}</span>
                        <span className="text-[11px] text-fg-subtle">{isAdmin ? 'Admin' : 'Scouter'} · Settings</span>
                    </span>
                </Link>
            </div>
        </aside>
    );
}
