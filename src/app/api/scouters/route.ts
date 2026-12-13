import { NextResponse } from 'next/server';
import { authErrorResponse, requireSession } from '@/app/lib/auth/session';
import { listScouters } from '@/app/lib/db/scouters';
import { serverError } from '@/app/lib/api-helpers';

export const dynamic = 'force-dynamic';

export async function GET() {
    try {
        await requireSession();
        const scouters = await listScouters({ activeOnly: true });
        return NextResponse.json({ scouters: scouters.map(s => ({ id: s.id, name: s.name, present: s.present })) });
    } catch (e) {
        return authErrorResponse(e) ?? serverError(e, 'Could not load scouters.');
    }
}
