import { NextResponse } from 'next/server';
import { authErrorResponse, requireAdmin } from '@/app/lib/auth/session';
import { parseBody, serverError } from '@/app/lib/api-helpers';
import { getSettings, setSetting } from '@/app/lib/db/settings';
import { settingsSchema } from '../events/schema';

export const dynamic = 'force-dynamic';

export async function GET() {
    try {
        await requireAdmin();
        return NextResponse.json({ settings: await getSettings() });
    } catch (e) {
        return authErrorResponse(e) ?? serverError(e, 'Could not load settings.');
    }
}

export async function PUT(request: Request) {
    try {
        await requireAdmin();
        const { data, error } = await parseBody(request, settingsSchema);
        if (error) return error;
        if (data.rosterLocked !== undefined) await setSetting('roster_locked', data.rosterLocked);
        if (data.scoutingOpen !== undefined) await setSetting('scouting_open', data.scoutingOpen);
        if (data.includeFlagged !== undefined) await setSetting('include_flagged', data.includeFlagged);
        return NextResponse.json({ settings: await getSettings() });
    } catch (e) {
        return authErrorResponse(e) ?? serverError(e, 'Could not save settings.');
    }
}
