'use client';

import clsx from 'clsx';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { GROUP_LABELS, homeLabel, isActivePath, routesFor, type RouteGroup } from '@/app/lib/routes';
import { LogoMark, Wordmark } from '@/app/ui/primitives/logo';
import { useSession } from '@/app/lib/auth/use-session';
import { Tag } from '@/app/ui/primitives/pill';
import { ROLE_LABELS } from '@/app/lib/types';

const ORDER: RouteGroup[] = ['scout', 'analyze', 'picklist', 'admin'];

export function Sidebar({ pendingCount }: { pendingCount: number }) {
    const pathname = usePathname();
    const { session } = useSession();
    const role = session?.role ?? 'scouter';
    const routes = routesFor(role);
    return (
        <aside className="hidden sm:flex flex-col w-16 lg:w-60 shrink-0 h-dvh sticky top-0 bg-surface/40 border-r border-line/[0.07]">
            <Link href="/" className="focus-ring flex items-center gap-2.5 h-14 px-4 lg:px-5 border-b border-line/[0.07] rounded-none">
                <LogoMark className="w-8 h-8" />
                <Wordmark className="hidden lg:inline text-lg" />
            </Link>
            <nav className="flex-1 overflow-y-auto no-scrollbar py-3 px-2 lg:px-3" aria-label="Main">
                {ORDER.map(group => {
                    const items = routes.filter(r => r.group === group);
                    if (items.length === 0) return null;
                    return (
                        <div key={group} className="mb-3">
                            <div className="hidden lg:block px-3 pt-2 pb-1.5 text-xs font-semibold uppercase tracking-wide text-fg-subtle">{GROUP_LABELS[group]}</div>
                            {items.map(r => {
                                // The deepest matching item wins, so /admin/scouters does not also light up /admin.
                                const active = isActivePath(pathname, r.path) && !items.some(o => o !== r && o.path.length > r.path.length && isActivePath(pathname, o.path));
                                const Icon = active && r.activeIcon ? r.activeIcon : r.icon;
                                const label = r.path === '/' ? homeLabel(role) : r.label;
                                return (
                                    <Link key={r.path} href={r.path} aria-current={active ? 'page' : undefined} title={label}
                                        className={clsx('focus-ring flex items-center gap-3 h-10 lg:h-9 rounded-lg px-3 text-sm transition-colors cursor-pointer w-full',
                                            active ? 'bg-brand/10 text-brand font-semibold' : 'text-fg-muted hover:text-fg hover:bg-surface-3')}>
                                        <Icon className="w-5 h-5 shrink-0" aria-hidden="true" />
                                        <span className="hidden lg:inline flex-1 truncate">{label}</span>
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
                        <span className="text-[11px] text-fg-subtle" data-testid="role-label">{ROLE_LABELS[role]} · Settings</span>
                    </span>
                </Link>
            </div>
        </aside>
    );
}
