'use client';

import { CalendarDaysIcon, UserGroupIcon, TableCellsIcon, ChartBarIcon, AdjustmentsHorizontalIcon, FlagIcon, QrCodeIcon, ArrowDownTrayIcon } from '@heroicons/react/24/outline';
import { PageHeader, PageBody } from '@/app/ui/primitives/page-header';
import { TileLink } from '@/app/ui/primitives/card';

export default function AdminHub() {
    return (
        <div className="flex flex-col h-full">
            <PageHeader title="Admin" back={{ href: '/', label: 'Home' }} />
            <PageBody>
                <div className="max-w-5xl w-full mx-auto grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    <TileLink href="/admin/event" icon={CalendarDaysIcon} title="Event" description="Pick the event, sync TBA and Statbotics" />
                    <TileLink href="/admin/scouters" icon={UserGroupIcon} title="Scouters" description="Roster, presence, archive" accent="info" />
                    <TileLink href="/admin/assignments" icon={TableCellsIcon} title="Assignments" description="Who scouts which station" accent="info" />
                    <TileLink href="/admin/coverage" icon={ChartBarIcon} title="Coverage" description="Which slots are scouted" accent="violet" />
                    <TileLink href="/admin/spr" icon={AdjustmentsHorizontalIcon} title="SPR" description="Scouter accuracy vs official scores" accent="violet" />
                    <TileLink href="/admin/flags" icon={FlagIcon} title="Flags" description="Reports that need a look" accent="warn" />
                    <TileLink href="/admin/scan" icon={QrCodeIcon} title="Scan QR" description="Receive reports from offline phones" accent="warn" />
                    <TileLink href="/admin/export" icon={ArrowDownTrayIcon} title="Export" description="Picklist CSV for ThunderPick" accent="danger" />
                </div>
            </PageBody>
        </div>
    );
}
