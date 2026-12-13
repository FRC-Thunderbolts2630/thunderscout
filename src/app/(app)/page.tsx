'use client';

import { useSession } from '@/app/lib/auth/use-session';
import { can } from '@/app/lib/auth/permissions';
import { ScouterHome } from '@/app/ui/home/scouter-home';
import { StrategyHome } from '@/app/ui/home/strategy-home';
import { LeadHome } from '@/app/ui/home/lead-home';

/** One home per job: strategy and admin see our next match, leads the scouting board, scouters their shift. */
export default function HomePage() {
    const { session } = useSession();
    if (can(session?.role, 'strategy')) return <StrategyHome />;
    if (can(session?.role, 'manageScouting')) return <LeadHome />;
    return <ScouterHome />;
}
