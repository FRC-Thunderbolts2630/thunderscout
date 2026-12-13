import clsx from 'clsx';

/** Rows of shimmering placeholders with the geometry of a list/table. */
export function SkeletonRows({ rows = 8, height = 52, className }: { rows?: number; height?: number; className?: string }) {
    return (
        <div className={clsx('rounded-2xl border border-line/[0.08] bg-surface overflow-hidden', className)} aria-busy="true" aria-label="Loading">
            {Array.from({ length: rows }).map((_, i) => (
                <div key={i} className="flex items-center gap-4 px-4 border-b border-line/[0.05] last:border-b-0" style={{ height, opacity: 1 - i * 0.07 }}>
                    <div className="skeleton h-8 w-12 rounded-lg" />
                    <div className="skeleton h-4 w-24" />
                    <div className="hidden sm:flex flex-1 gap-4 justify-end">
                        {Array.from({ length: 4 }).map((_, j) => <div key={j} className="skeleton h-4 w-16" />)}
                    </div>
                </div>
            ))}
        </div>
    );
}

export function SkeletonCards({ count = 3, className }: { count?: number; className?: string }) {
    return (
        <div className={clsx('grid gap-3', className ?? 'sm:grid-cols-3')} aria-busy="true" aria-label="Loading">
            {Array.from({ length: count }).map((_, i) => (
                <div key={i} className="rounded-2xl border border-line/[0.08] bg-surface px-4 py-3.5">
                    <div className="skeleton h-3 w-20" />
                    <div className="skeleton h-8 w-24 mt-2" />
                </div>
            ))}
        </div>
    );
}
