import { NextResponse } from 'next/server';
import { authErrorResponse, requireCap } from '@/app/lib/auth/session';
import { jsonError, serverError } from '@/app/lib/api-helpers';
import { getScouter, resetPin } from '@/app/lib/db/scouters';
import { canManageUser } from '@/app/lib/auth/permissions';

export const dynamic = 'force-dynamic';

/** Forget the user's PIN (and any lockout): they choose a new one at next login. */
export async function POST(_r: Request, { params }: { params: Promise<{ id: string }> }) {
    try {
        const actor = await requireCap('manageScouting');
        const id = Number((await params).id);
        const target = await getScouter(id);
        if (!target) return jsonError('User not found.', 404);
        if (!canManageUser(actor.role, target.role)) return jsonError("Only an admin can reset an admin's PIN.", 403, { reason: 'forbidden' });
        await resetPin(id);
        return NextResponse.json({ ok: true });
    } catch (e) {
        return authErrorResponse(e) ?? serverError(e, 'Could not reset the PIN.');
    }
}
