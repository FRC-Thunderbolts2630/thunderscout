'use client';

import clsx from 'clsx';
import Link from 'next/link';
import { ArrowLeftIcon, EllipsisHorizontalIcon } from '@heroicons/react/24/outline';
import { IconButton } from './button';
import { MenuButton, type MenuItem } from './menu';
import { LogoMark, Wordmark } from './logo';

/**
 * ThunderPick's TopBar, generalised. Every page keeps this header: optional
 * back link, mark + eyebrow wordmark, title, status slot, primary action,
 * overflow menu, and a thin progress bar while busy.
 */
export function PageHeader({
    title,
    back,
    eyebrow,
    status,
    primary,
    menuItems,
    busy,
    loading,
    suffix = 'Scout',
    children,
}: {
    title: React.ReactNode;
    back?: { href: string; label: string };
    /** Small line above the title. Defaults to the wordmark. */
    eyebrow?: React.ReactNode;
    status?: React.ReactNode;
    primary?: React.ReactNode;
    menuItems?: MenuItem[];
    busy?: boolean;
    loading?: boolean;
    suffix?: 'Scout' | 'Pick';
    /** Extra row under the header (filters, steppers). */
    children?: React.ReactNode;
}) {
    return (
        <header className="relative shrink-0 z-40 pt-safe bg-bg/85 backdrop-blur-md border-b border-line/[0.07]">
            <div className="flex items-center gap-2 sm:gap-3 h-14 px-3 sm:px-5">
                {back && (
                    <>
                        <Link
                            href={back.href}
                            className="focus-ring group flex items-center justify-center gap-2 rounded-lg w-10 sm:w-auto sm:pl-1 sm:pr-2 h-10 -ml-1 shrink-0 text-fg-muted hover:text-fg hover:bg-surface-3 transition-colors"
                            title={back.label}
                        >
                            <ArrowLeftIcon className="w-5 h-5 sm:w-4 sm:h-4 transition-transform group-hover:-translate-x-0.5" aria-hidden="true" />
                            <span className="sr-only sm:not-sr-only text-sm font-semibold">{back.label}</span>
                        </Link>
                        <span className="hidden sm:block h-6 w-px bg-line/10" aria-hidden="true" />
                    </>
                )}
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <LogoMark className={clsx('w-7 h-7', back ? 'hidden md:inline-flex' : 'inline-flex sm:hidden md:inline-flex')} />
                    <div className="min-w-0 flex flex-col justify-center leading-tight">
                        <span className="hidden md:block text-[11px] font-semibold uppercase tracking-wider text-fg-subtle">
                            {eyebrow ?? <Wordmark className="text-[11px]" suffix={suffix} />}
                        </span>
                        <h1 className="flex items-center gap-2 min-w-0 text-[15px] sm:text-base font-semibold">
                            {loading
                                ? <span className="skeleton inline-block h-4 w-40 align-middle" aria-label="Loading" />
                                : <span className="truncate">{title}</span>}
                        </h1>
                    </div>
                    {status}
                </div>
                <div className="flex items-center gap-1.5 sm:gap-2">
                    {loading ? <span className="skeleton h-10 w-24 sm:w-32 rounded-lg" aria-hidden="true" /> : primary}
                    {menuItems && menuItems.length > 0 && (
                        <MenuButton
                            items={menuItems}
                            width={250}
                            label="More actions"
                            renderTrigger={(p) => (
                                <IconButton label="More actions" variant="ghost" {...p}>
                                    <EllipsisHorizontalIcon className="w-5 h-5" />
                                </IconButton>
                            )}
                        />
                    )}
                </div>
            </div>
            {children}
            {busy && (
                <div className="absolute left-0 right-0 bottom-0 h-0.5 overflow-hidden" role="progressbar" aria-label="Loading">
                    <div className="h-full w-1/3 bg-brand motion-safe:animate-progress" />
                </div>
            )}
        </header>
    );
}

/** Standard page body: fills the viewport under the header, scrolls inside. */
export function PageBody({ children, className, scroll = true }: { children: React.ReactNode; className?: string; scroll?: boolean }) {
    return (
        <main className={clsx('flex-1 min-h-0 flex flex-col gap-3 px-4 sm:px-5 pt-3 sm:pt-4 pb-3 sm:pb-4 animate-fade-in', scroll && 'overflow-y-auto overscroll-contain', className)}>
            {children}
        </main>
    );
}
