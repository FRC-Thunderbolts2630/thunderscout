import { NextResponse } from 'next/server';
import { authErrorResponse, requireCap } from '@/app/lib/auth/session';
import { isUniqueViolation, parseBody, serverError } from '@/app/lib/api-helpers';
import { createScouter } from '@/app/lib/db/scouters';
import { canManageUser } from '@/app/lib/auth/permissions';
import { bulkScoutersSchema } from '../schema';

export const dynamic = 'force-dynamic';

type RowResult = { name: string; username: string; status: 'created' | 'name_taken' | 'forbidden'; id?: number };

/** Add many users at once (the lead pastes a list). Each user chooses their PIN at first sign-in. */
export async function POST(request: Request) {
    try {
        const actor = await requireCap('manageScouting');
        const { data, error } = await parseBody(request, bulkScoutersSchema);
        if (error) return error;
        const results: RowResult[] = [];
        for (const u of data.users) {
            if (!canManageUser(actor.role, null, u.role)) { results.push({ name: u.name, username: u.username, status: 'forbidden' }); continue; }
            try {
                const s = await createScouter({ name: u.name, username: u.username, role: u.role });
                results.push({ name: u.name, username: s.username, status: 'created', id: s.id });
            } catch (e) {
                if (isUniqueViolation(e as { code?: string })) results.push({ name: u.name, username: u.username, status: 'name_taken' });
                else throw e;
            }
        }
        const created = results.filter(r => r.status === 'created').length;
        return NextResponse.json({ results, created }, { status: created ? 201 : 200 });
    } catch (e) {
        return authErrorResponse(e) ?? serverError(e, 'Could not add the users.');
    }
}
