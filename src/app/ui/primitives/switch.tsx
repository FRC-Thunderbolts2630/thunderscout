'use client';

import clsx from 'clsx';

/** Row with a label and a switch (ThunderPick's ToggleRow). */
export function Switch({ icon: Icon, label, checked, onChange, hint, disabled, className }: {
    icon?: React.ComponentType<{ className?: string }>;
    label: React.ReactNode;
    checked: boolean;
    onChange: (v: boolean) => void;
    hint?: React.ReactNode;
    disabled?: boolean;
    className?: string;
}) {
    return (
        <button
            type="button"
            role="switch"
            aria-checked={checked}
            disabled={disabled}
            onClick={() => onChange(!checked)}
            className={clsx('focus-ring w-full flex items-center gap-2.5 h-11 sm:h-10 px-1.5 rounded-lg hover:bg-surface-3 text-[15px] sm:text-sm text-fg cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed', className)}
        >
            {Icon && <Icon className="w-4 h-4 text-fg-muted" aria-hidden="true" />}
            <span className="flex-1 text-left">{label}</span>
            {hint && <span className="text-[11px] text-fg-subtle">{hint}</span>}
            <span className={clsx('relative w-9 h-5 rounded-full transition-colors shrink-0', checked ? 'bg-brand' : 'bg-surface-3 border border-line/15')} aria-hidden="true">
                <span className={clsx('absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform', checked ? 'translate-x-[18px]' : 'translate-x-0.5')} />
            </span>
        </button>
    );
}
