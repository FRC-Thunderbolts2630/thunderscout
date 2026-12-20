import { NextResponse } from 'next/server';
import { authErrorResponse, requireCap } from '@/app/lib/auth/session';
import { isUniqueViolation, jsonError, parseBody, serverError } from '@/app/lib/api-helpers';
import { deletePicklist, getPicklist, updatePicklist } from '@/app/lib/db/picklists';
import { picklistUpdateSchema, uuidSchema } from '../schema';

export const dynamic = 'force-dynamic';

type Context = { params: Promise<{ id: string }> };
const notFound = () => jsonError('Picklist not found. It may have been deleted.', 404, { reason: 'not_found' });

export async function GET(_request: Request, { params }: Context) {
    try {
        await requireCap('picklist');
        const { id } = await params;
        if (!uuidSchema.safeParse(id).success) return notFound();
        const picklist = await getPicklist(id);
        return picklist ? NextResponse.json({ picklist }) : notFound();
    } catch (e) {
        return authErrorResponse(e) ?? serverError(e, 'Could not load the picklist.');
    }
}

/** Save over `version`; 409 version_conflict (with currentVersion) when a teammate saved since. */
export async function PUT(request: Request, { params }: Context) {
    try {
        const session = await requireCap('picklist');
        const { id } = await params;
        if (!uuidSchema.safeParse(id).success) return notFound();
        const { data, error } = await parseBody(request, picklistUpdateSchema);
        if (error) return error;
        const { version, force, ...input } = data;
        let result;
        try {
            result = await updatePicklist(id, input, version, session.scouterId, !!force);
        } catch (e) {
            if (isUniqueViolation(e as { code?: string })) return jsonError(`A picklist named "${input.name}" already exists for this event.`, 409, { reason: 'name_taken' });
            throw e;
        }
        if (!result) return notFound();
        if ('conflict' in result) return jsonError('Someone else saved this picklist after you opened it.', 409, { reason: 'version_conflict', currentVersion: result.currentVersion });
        return NextResponse.json({ picklist: result });
    } catch (e) {
        return authErrorResponse(e) ?? serverError(e, 'Could not save the picklist.');
    }
}

export async function DELETE(_request: Request, { params }: Context) {
    try {
        await requireCap('picklist');
        const { id } = await params;
        if (!uuidSchema.safeParse(id).success) return notFound();
        await deletePicklist(id);
        return new NextResponse(null, { status: 204 });
    } catch (e) {
        return authErrorResponse(e) ?? serverError(e, 'Could not delete the picklist.');
    }
}
