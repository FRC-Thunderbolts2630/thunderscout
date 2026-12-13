import { NextResponse } from 'next/server';
import { authErrorResponse, requireCap } from '@/app/lib/auth/session';
import { parseBody, serverError } from '@/app/lib/api-helpers';
import { deleteAssignment, updateAssignment } from '@/app/lib/db/assignments';
import { updateSchema } from '../schema';

export const dynamic = 'force-dynamic';

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
    try {
        await requireCap('manageScouting');
        const { data, error } = await parseBody(request, updateSchema);
        if (error) return error;
        await updateAssignment(Number((await params).id), data.scouterId);
        return NextResponse.json({ ok: true });
    } catch (e) {
        return authErrorResponse(e) ?? serverError(e, 'Could not update the assignment.');
    }
}

export async function DELETE(_r: Request, { params }: { params: Promise<{ id: string }> }) {
    try {
        await requireCap('manageScouting');
        await deleteAssignment(Number((await params).id));
        return new NextResponse(null, { status: 204 });
    } catch (e) {
        return authErrorResponse(e) ?? serverError(e, 'Could not delete the assignment.');
    }
}
