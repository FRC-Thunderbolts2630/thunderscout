import 'server-only';
import { NextResponse } from 'next/server';
import type { Session } from '@/app/lib/types';
import type { AuthRow } from '@/app/lib/db/scouters';
import { recordLoginSuccess, touchDevice } from '@/app/lib/db/scouters';
import { OUR_TEAM } from '@/app/lib/our-team';
import { withSessionCookie } from './session';

/** Issue the session cookie for a verified user. */
export async function startSession(user: Pick<AuthRow, 'id' | 'name' | 'username' | 'role'>, deviceId: string, userAgent: string | null): Promise<NextResponse> {
    await recordLoginSuccess(user.id);
    await touchDevice(deviceId, user.id, userAgent);
    const session: Session = { scouterId: user.id, name: user.name, username: user.username, role: user.role, deviceId, ourTeam: OUR_TEAM };
    return withSessionCookie(NextResponse.json({ session }), session);
}
