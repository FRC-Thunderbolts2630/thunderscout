import { NextResponse } from 'next/server';
import { authErrorResponse, requireAdmin } from '@/app/lib/auth/session';
import { isUniqueViolation, jsonError, parseBody, serverError } from '@/app/lib/api-helpers';
import { deleteScouter, updateScouter } from '@/app/lib/db/scouters';
import { updateScouterSchema } from '../schema';

export const dynamic = 'force-dynamic';

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
    try {
        await requireAdmin();
        const id = Number((await params).id);
        const { data, error } = await parseBody(request, updateScouterSchema);
        if (error) return error;
        try {
            return NextResponse.json({ scouter: await updateScouter(id, data) });
        } catch (e) {
            if (isUniqueViolation(e as { code?: string })) return jsonError('A scouter with that name already exists.', 409, { reason: 'name_taken' });
            throw e;
        }
    } catch (e) {
        return authErrorResponse(e) ?? serverError(e, 'Could not update the scouter.');
    }
}

export async function DELETE(_r: Request, { params }: { params: Promise<{ id: string }> }) {
    try {
        await requireAdmin();
        const id = Number((await params).id);
        try {
            await deleteScouter(id);
        } catch (e) {
            // Has reports: archive instead of deleting.
            await updateScouter(id, { active: false });
            return NextResponse.json({ archived: true });
        }
        return new NextResponse(null, { status: 204 });
    } catch (e) {
        return authErrorResponse(e) ?? serverError(e, 'Could not remove the scouter.');
    }
}
