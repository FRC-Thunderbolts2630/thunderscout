import clsx from 'clsx';
import Link from 'next/link';

/** Standard card surface. */
export function Card({ children, className, as: Tag = 'div', ...rest }: { children: React.ReactNode; className?: string; as?: 'div' | 'section' | 'article' } & React.HTMLAttributes<HTMLElement>) {
    return <Tag className={clsx('rounded-2xl border border-line/[0.08] bg-surface', className)} {...rest}>{children}</Tag>;
}

export function CardLabel({ children, className }: { children: React.ReactNode; className?: string }) {
    return <div className={clsx('text-[11px] sm:text-xs uppercase tracking-wider font-semibold text-fg-muted', className)}>{children}</div>;
}

/** Clickable tile (ThunderPick's hero tiles). */
export function TileLink({ href, icon: Icon, title, description, accent = 'brand', badge, className, testId }: {
    href: string;
    icon: React.ComponentType<{ className?: string }>;
    title: React.ReactNode;
    description?: React.ReactNode;
    accent?: 'brand' | 'info' | 'violet' | 'warn' | 'danger';
    badge?: React.ReactNode;
    className?: string;
    testId?: string;
}) {
    const color = { brand: 'text-brand', info: 'text-info', violet: 'text-violet-300', warn: 'text-warn', danger: 'text-danger' }[accent];
    return (
        <Link href={href} data-testid={testId} className={clsx('focus-ring group relative rounded-2xl border border-line/10 bg-surface p-4 hover:border-brand/40 hover:bg-surface-2 transition-colors cursor-pointer', className)}>
            <div className="flex items-start justify-between gap-2">
                <Icon className={clsx('w-6 h-6', color)} aria-hidden="true" />
                {badge}
            </div>
            <div className="mt-2 font-semibold">{title}</div>
            {description && <div className="text-sm text-fg-muted">{description}</div>}
        </Link>
    );
}
