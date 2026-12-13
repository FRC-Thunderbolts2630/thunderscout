import { NextResponse } from 'next/server';
import { parseBody, serverError } from '@/app/lib/api-helpers';
import { isTeamPasscode } from '@/app/lib/auth/passcodes';
import { cookieDays, sessionCookieOptions, signSession } from '@/app/lib/auth/jwt';
import { findScouterByName, createScouter, touchDevice } from '@/app/lib/db/scouters';
import { getSetting } from '@/app/lib/db/settings';
import { OUR_TEAM } from '@/app/lib/our-team';
import { sessionSchema } from '../schema';
import type { Session } from '@/app/lib/types';

export const dynamic = 'force-dynamic';

/** Step 2 of login: passcode + chosen name -> session cookie. */
export async function POST(request: Request) {
    try {
        const { data, error } = await parseBody(request, sessionSchema);
        if (error) return error;
        if (!isTeamPasscode(data.passcode)) {
            return NextResponse.json({ message: "That passcode didn't work.", reason: 'bad_passcode' }, { status: 401 });
        }
        let scouter = await findScouterByName(data.scouterName);
        if (scouter && !scouter.active) {
            return NextResponse.json({ message: 'That name was archived. Ask a scouting lead.', reason: 'archived' }, { status: 403 });
        }
        if (!scouter) {
            const locked = await getSetting<boolean>('roster_locked', false);
            if (locked) return NextResponse.json({ message: 'The roster is locked. Pick your name from the list or ask a scouting lead.', reason: 'roster_locked' }, { status: 403 });
            scouter = await createScouter(data.scouterName);
        }
        await touchDevice(data.deviceId, scouter.id, request.headers.get('user-agent'));

        const session: Session = { scouterId: scouter.id, name: scouter.name, role: 'scouter', deviceId: data.deviceId, ourTeam: OUR_TEAM };
        const token = await signSession({ sub: String(scouter.id), name: scouter.name, role: 'scouter', dev: data.deviceId, team: OUR_TEAM });
        const res = NextResponse.json({ session });
        res.cookies.set({ ...sessionCookieOptions(cookieDays('scouter')), value: token });
        return res;
    } catch (e) {
        return serverError(e, 'Could not start the session.');
    }
}
