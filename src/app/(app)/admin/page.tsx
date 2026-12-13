'use client';

import { CalendarDaysIcon, UserGroupIcon, TableCellsIcon, ChartBarIcon, AdjustmentsHorizontalIcon, FlagIcon, QrCodeIcon, ArrowDownTrayIcon, SignalIcon } from '@heroicons/react/24/outline';
import { PageHeader, PageBody } from '@/app/ui/primitives/page-header';
import { TileLink } from '@/app/ui/primitives/card';
import { useSession } from '@/app/lib/auth/use-session';
import { can } from '@/app/lib/auth/permissions';

export default function AdminHub() {
    const { session } = useSession();
    const role = session?.role;
    return (
        <div className="flex flex-col h-full">
            <PageHeader title="Manage" back={{ href: '/', label: 'Home' }} />
            <PageBody>
                <div className="max-w-5xl w-full mx-auto grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    <TileLink href="/admin/board" icon={SignalIcon} title="Scouting board" description="Who scouts now, who is on a break" />
                    <TileLink href="/admin/scouters" icon={UserGroupIcon} title="Users" description="Accounts, roles, PIN reset, event days" accent="info" />
                    <TileLink href="/admin/assignments" icon={TableCellsIcon} title="Assignments" description="Automatic, with equal breaks" accent="info" />
                    <TileLink href="/admin/coverage" icon={ChartBarIcon} title="Coverage" description="Which slots are scouted" accent="violet" />
                    <TileLink href="/admin/spr" icon={AdjustmentsHorizontalIcon} title="SPR" description="Scouter accuracy vs official scores" accent="violet" />
                    <TileLink href="/admin/flags" icon={FlagIcon} title="Flags" description="Reports that need a look" accent="warn" />
                    <TileLink href="/admin/scan" icon={QrCodeIcon} title="Scan QR" description="Receive reports from offline phones" accent="warn" />
                    {can(role, 'manageEvent') && <TileLink href="/admin/event" icon={CalendarDaysIcon} title="Event" description="Pick the event, sync TBA and Statbotics" accent="danger" />}
                    {can(role, 'strategy') && <TileLink href="/admin/export" icon={ArrowDownTrayIcon} title="Export" description="Picklist CSV for ThunderPick" accent="danger" />}
                </div>
            </PageBody>
        </div>
    );
}
