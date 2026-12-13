import { NextResponse } from 'next/server';
import { authErrorResponse, requireCap } from '@/app/lib/auth/session';
import { isUniqueViolation, jsonError, parseBody, serverError } from '@/app/lib/api-helpers';
import { deleteScouter, getScouter, updateScouter } from '@/app/lib/db/scouters';
import { canManageUser } from '@/app/lib/auth/permissions';
import { autoAssignActive } from '@/app/lib/assignments/auto-assign';
import { updateScouterSchema } from '../schema';

export const dynamic = 'force-dynamic';

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
    try {
        const actor = await requireCap('manageScouting');
        const id = Number((await params).id);
        const { data, error } = await parseBody(request, updateScouterSchema);
        if (error) return error;
        const target = await getScouter(id);
        if (!target) return jsonError('User not found.', 404);
        if (!canManageUser(actor.role, target.role, data.role)) return jsonError('Only an admin can change an admin account or give the admin role.', 403, { reason: 'forbidden' });
        if (id === actor.scouterId && data.role && data.role !== target.role) return jsonError('You cannot change your own role.', 400, { reason: 'self_role' });
        if (id === actor.scouterId && data.active === false) return jsonError('You cannot archive yourself.', 400, { reason: 'self_archive' });
        try {
            const scouter = await updateScouter(id, data);
            if (data.present !== undefined || data.active !== undefined || data.role !== undefined) await autoAssignActive(`user ${scouter.username} changed`);
            return NextResponse.json({ scouter });
        } catch (e) {
            if (isUniqueViolation(e as { code?: string })) return jsonError('That name or username is already taken.', 409, { reason: 'name_taken' });
            throw e;
        }
    } catch (e) {
        return authErrorResponse(e) ?? serverError(e, 'Could not update the user.');
    }
}

export async function DELETE(_r: Request, { params }: { params: Promise<{ id: string }> }) {
    try {
        const actor = await requireCap('manageScouting');
        const id = Number((await params).id);
        const target = await getScouter(id);
        if (!target) return new NextResponse(null, { status: 204 });
        if (!canManageUser(actor.role, target.role)) return jsonError('Only an admin can remove an admin account.', 403, { reason: 'forbidden' });
        try {
            await deleteScouter(id);
        } catch {
            await updateScouter(id, { active: false }); // has reports: archive instead of deleting
            await autoAssignActive(`user ${target.username} archived`);
            return NextResponse.json({ archived: true });
        }
        await autoAssignActive(`user ${target.username} removed`);
        return new NextResponse(null, { status: 204 });
    } catch (e) {
        return authErrorResponse(e) ?? serverError(e, 'Could not remove the user.');
    }
}
