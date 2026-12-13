'use client';

import { SparklesIcon } from '@heroicons/react/24/outline';
import { PageHeader } from '@/app/ui/primitives/page-header';
import { EmptyState } from '@/app/ui/primitives/empty-state';

/** Placeholder page while a phase is still being built. */
export function ComingSoon({ title, phase, back = { href: '/', label: 'Home' } }: { title: string; phase: string; back?: { href: string; label: string } }) {
    return (
        <div className="flex flex-col h-full">
            <PageHeader title={title} back={back} />
            <EmptyState icon={SparklesIcon} title={`${title} is on its way`} description={`This screen arrives with ${phase}.`} />
        </div>
    );
}
