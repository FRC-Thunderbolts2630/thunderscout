import clsx from 'clsx';

export type PillTone = 'brand' | 'info' | 'violet' | 'warn' | 'danger' | 'muted' | 'subtle';

const tones: Record<PillTone, string> = {
    brand: 'bg-brand/10 text-brand',
    info: 'bg-info/15 text-info',
    violet: 'bg-violet-400/15 text-violet-300',
    warn: 'bg-warn/15 text-warn',
    danger: 'bg-danger/10 text-danger',
    muted: 'bg-surface-3/70 text-fg-muted',
    subtle: 'text-fg-subtle',
};

/** Small status pill (ThunderPick's SaveIndicator / count chip style). */
export function Pill({ tone = 'muted', dot, icon: Icon, children, className, title, testId, role }: {
    tone?: PillTone;
    dot?: boolean;
    icon?: React.ComponentType<{ className?: string }>;
    children: React.ReactNode;
    className?: string;
    title?: string;
    testId?: string;
    role?: string;
}) {
    return (
        <span role={role} data-testid={testId} title={title} className={clsx('inline-flex items-center gap-1.5 shrink-0 h-7 rounded-full px-2.5 text-xs font-medium whitespace-nowrap', tones[tone], className)}>
            {dot && <span className="w-1.5 h-1.5 rounded-full bg-current" aria-hidden="true" />}
            {Icon && <Icon className="w-3.5 h-3.5" aria-hidden="true" />}
            {children}
        </span>
    );
}

/** Tiny label pill used inside tables/cards. */
export function Tag({ tone = 'muted', children, className }: { tone?: PillTone; children: React.ReactNode; className?: string }) {
    return <span className={clsx('inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold', tones[tone], className)}>{children}</span>;
}
