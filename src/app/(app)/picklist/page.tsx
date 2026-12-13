'use client';

import { ListBulletIcon, ArrowTopRightOnSquareIcon, ArrowDownTrayIcon } from '@heroicons/react/24/outline';
import Link from 'next/link';
import { PageHeader } from '@/app/ui/primitives/page-header';
import { EmptyState } from '@/app/ui/primitives/empty-state';
import { Button } from '@/app/ui/primitives/button';

const PICKLIST_URL = process.env.NEXT_PUBLIC_PICKLIST_URL ?? 'https://quick-pick-psi.vercel.app';

/** Merge seam: ThunderPick moves in here later. */
export default function PicklistPlaceholder() {
    return (
        <div className="flex flex-col h-full">
            <PageHeader title="Picklist" suffix="Pick" back={{ href: '/', label: 'Home' }} />
            <EmptyState
                icon={ListBulletIcon}
                title="Picklist lives in ThunderPick for now"
                description="Export this event's scouting data and paste it into ThunderPick. The picklist moves into ThunderScout in a later release."
                actions={
                    <>
                        <a href={PICKLIST_URL} target="_blank" rel="noopener" className="focus-ring inline-flex items-center gap-2 h-12 px-6 rounded-lg bg-brand text-on-brand font-semibold text-base hover:bg-[#3ad571]">
                            <ArrowTopRightOnSquareIcon className="w-5 h-5" /> Open ThunderPick
                        </a>
                        <Link href="/admin/export"><Button size="lg" variant="outline"><ArrowDownTrayIcon className="w-5 h-5" /> Export scouting CSV</Button></Link>
                    </>
                }
            />
        </div>
    );
}
