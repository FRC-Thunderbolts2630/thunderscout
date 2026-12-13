import clsx from 'clsx';

/** Hero-style empty state (ThunderPick's "No picklist open"). */
export function EmptyState({ icon: Icon, title, description, actions, className, compact }: {
    icon: React.ComponentType<{ className?: string }>;
    title: React.ReactNode;
    description?: React.ReactNode;
    actions?: React.ReactNode;
    className?: string;
    compact?: boolean;
}) {
    if (compact) {
        return (
            <div className={clsx('rounded-2xl border border-dashed border-line/15 bg-surface/50 px-6 py-8 text-center animate-fade-up', className)}>
                <Icon className="mx-auto w-7 h-7 text-fg-subtle" aria-hidden="true" />
                <div className="mt-2 font-semibold">{title}</div>
                {description && <p className="mt-1 text-sm text-fg-muted text-balance">{description}</p>}
                {actions && <div className="mt-4 flex flex-wrap items-center justify-center gap-2">{actions}</div>}
            </div>
        );
    }
    return (
        <div className={clsx('flex-1 flex items-center justify-center px-4 py-10 animate-fade-up', className)}>
            <div className="relative w-full max-w-lg text-center">
                <div className="pointer-events-none absolute left-1/2 top-0 -translate-x-1/2 -translate-y-1/3 h-48 w-48 rounded-full bg-brand/20 blur-3xl" aria-hidden="true" />
                <div className="relative mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-2xl bg-surface-2 border border-line/10 shadow-pop">
                    <Icon className="w-8 h-8 text-brand" aria-hidden="true" />
                </div>
                <h2 className="relative font-display text-2xl sm:text-3xl font-bold tracking-tight">{title}</h2>
                {description && <p className="relative mt-2 text-fg-muted text-balance">{description}</p>}
                {actions && <div className="relative mt-6 flex flex-col sm:flex-row items-center justify-center gap-2">{actions}</div>}
            </div>
        </div>
    );
}
