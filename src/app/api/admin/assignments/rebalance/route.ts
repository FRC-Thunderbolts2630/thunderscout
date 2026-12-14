import { NextResponse } from 'next/server';
import { authErrorResponse, requireCap } from '@/app/lib/auth/session';
import { parseBody, serverError } from '@/app/lib/api-helpers';
import { setSetting } from '@/app/lib/db/settings';
import { updateEvent } from '@/app/lib/db/events';
import { autoAssign, resetAssignments } from '@/app/lib/assignments/auto-assign';
import { rebalanceSchema } from '../../scouters/schema';

export const dynamic = 'force-dynamic';

/**
 * - `dryRun`: preview for the setup panel (per-scouter matches, breaks, variety), nothing written.
 * - `create`: the lead's "Create assignments"; from then on changes rebuild automatically.
 * - otherwise: "Rebuild" now (optionally with a new block size / auto switch).
 */
export async function POST(request: Request) {
    try {
        await requireCap('manageScouting');
        const { data, error } = await parseBody(request, rebalanceSchema);
        if (error) return error;
        if (data.dryRun) return NextResponse.json(await autoAssign(data.eventId, 'preview', { dryRun: true, blockSize: data.blockSize }));
        if (data.reset) return NextResponse.json(await resetAssignments(data.eventId));
        if (data.blockSize !== undefined) await setSetting('assign_block_size', data.blockSize);
        if (data.auto !== undefined) await setSetting('auto_assign', data.auto);
        if (data.create) await updateEvent(data.eventId, { assignmentsCreatedAt: new Date().toISOString() });
        return NextResponse.json(await autoAssign(data.eventId, data.create ? 'assignments created' : 'rebuilt by the lead', { force: true }));
    } catch (e) {
        return authErrorResponse(e) ?? serverError(e, 'Could not build the assignments.');
    }
}
