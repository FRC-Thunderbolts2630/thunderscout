import { NextResponse } from 'next/server';
import { authErrorResponse, requireCap } from '@/app/lib/auth/session';
import { parseBody, serverError } from '@/app/lib/api-helpers';
import { setSetting } from '@/app/lib/db/settings';
import { autoAssign } from '@/app/lib/assignments/auto-assign';
import { rebalanceSchema } from '../../scouters/schema';

export const dynamic = 'force-dynamic';

/** "Rebalance now": rebuild the automatic assignments; optionally change the block size or switch auto on/off. */
export async function POST(request: Request) {
    try {
        await requireCap('manageScouting');
        const { data, error } = await parseBody(request, rebalanceSchema);
        if (error) return error;
        if (data.blockSize !== undefined) await setSetting('assign_block_size', data.blockSize);
        if (data.auto !== undefined) await setSetting('auto_assign', data.auto);
        return NextResponse.json(await autoAssign(data.eventId, 'rebalance requested', { force: true }));
    } catch (e) {
        return authErrorResponse(e) ?? serverError(e, 'Could not rebalance.');
    }
}
