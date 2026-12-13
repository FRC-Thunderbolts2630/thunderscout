import { NextResponse } from 'next/server';
import { parseBody, serverError } from '@/app/lib/api-helpers';
import { isTeamPasscode, passcodesConfigured } from '@/app/lib/auth/passcodes';
import { listScouters } from '@/app/lib/db/scouters';
import { getSetting } from '@/app/lib/db/settings';
import { loginSchema } from '../schema';

export const dynamic = 'force-dynamic';

/** Step 1 of login: verify the team passcode and return the roster to pick a name from. */
export async function POST(request: Request) {
    try {
        if (!passcodesConfigured()) return NextResponse.json({ message: 'Passcodes are not configured on the server.' }, { status: 500 });
        const { data, error } = await parseBody(request, loginSchema);
        if (error) return error;
        if (!isTeamPasscode(data.passcode)) {
            return NextResponse.json({ message: "That passcode didn't work.", reason: 'bad_passcode' }, { status: 401 });
        }
        const [scouters, rosterLocked] = await Promise.all([listScouters({ activeOnly: true }), getSetting<boolean>('roster_locked', false)]);
        return NextResponse.json({
            ok: true,
            scouters: scouters.map(s => ({ id: s.id, name: s.name })),
            rosterLocked,
        });
    } catch (e) {
        return serverError(e, 'Could not verify the passcode.');
    }
}
