'use client';

import { forwardRef } from 'react';
import { MagnifyingGlassIcon, XMarkIcon } from '@heroicons/react/24/outline';
import { Kbd } from './button';
import clsx from 'clsx';

export const SearchInput = forwardRef<HTMLInputElement, {
    value: string; onChange: (v: string) => void; placeholder?: string; label: string; inputMode?: 'numeric' | 'text'; shortcut?: string; className?: string;
}>(function SearchInput({ value, onChange, placeholder, label, inputMode, shortcut, className }, ref) {
    return (
        <div className={clsx('relative', className)}>
            <MagnifyingGlassIcon className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-fg-subtle" aria-hidden="true" />
            <input
                ref={ref}
                type="search"
                inputMode={inputMode}
                value={value}
                onChange={e => onChange(e.target.value)}
                onKeyDown={e => { if (e.key === 'Escape') { onChange(''); e.currentTarget.blur(); } }}
                placeholder={placeholder}
                aria-label={label}
                className="w-full h-10 rounded-xl bg-surface border border-line/[0.08] pl-9 pr-10 text-[16px] sm:text-sm text-fg placeholder:text-fg-subtle outline-none transition-colors hover:border-line/15 focus:border-brand/70 focus:ring-2 focus:ring-brand/20 [&::-webkit-search-cancel-button]:hidden"
            />
            <span className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center">
                {value
                    ? <button type="button" onClick={() => onChange('')} aria-label="Clear search" className="p-1 rounded-md text-fg-subtle hover:text-fg"><XMarkIcon className="w-4 h-4" /></button>
                    : shortcut ? <Kbd className="hidden sm:inline-flex">{shortcut}</Kbd> : null}
            </span>
        </div>
    );
});
