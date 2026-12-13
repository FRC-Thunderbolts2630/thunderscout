'use client';

import clsx from 'clsx';
import { ArrowUturnLeftIcon, ChevronLeftIcon, ChevronRightIcon } from '@heroicons/react/24/outline';
import { Button } from '@/app/ui/primitives/button';

/** Fixed bottom bar for full-screen forms: undo, back, next/submit. */
export function FormBottomBar({ undoLabel, onUndo, onBack, next }: {
    undoLabel?: string; onUndo?: () => void; onBack?: () => void;
    next: { label: string; onClick: () => void; disabled?: boolean; variant?: 'primary' | 'secondary'; loading?: boolean; icon?: React.ReactNode };
}) {
    return (
        <div className="shrink-0 pb-safe bg-bg/90 backdrop-blur-md border-t border-line/[0.07]">
            <div className="flex items-center gap-2 h-16 px-3 sm:px-4 max-w-3xl mx-auto">
                <Button variant="ghost" size="lg" className={clsx('px-3 min-w-[48px]', !onUndo && 'invisible')} onClick={onUndo} disabled={!undoLabel} aria-label={undoLabel ? `Undo ${undoLabel}` : 'Nothing to undo'} title={undoLabel ? `Undo ${undoLabel}` : undefined}>
                    <ArrowUturnLeftIcon className="w-5 h-5" />
                    <span className="hidden sm:inline max-w-[9rem] truncate text-sm">{undoLabel ? `Undo ${undoLabel}` : 'Undo'}</span>
                </Button>
                {onBack ? (
                    <Button variant="outline" size="lg" className="px-3" onClick={onBack} aria-label="Back"><ChevronLeftIcon className="w-5 h-5" /><span className="hidden sm:inline">Back</span></Button>
                ) : <span className="w-12" />}
                <Button variant={next.variant ?? 'primary'} size="lg" className="flex-1" onClick={next.onClick} disabled={next.disabled} loading={next.loading}>
                    {next.icon}{next.label}{!next.icon && <ChevronRightIcon className="w-5 h-5" />}
                </Button>
            </div>
        </div>
    );
}
