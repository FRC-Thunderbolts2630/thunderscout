import { jsonError, parseBody, serverError } from '@/app/lib/api-helpers';
import { createScouter, findForAuth, setPin, updateScouter } from '@/app/lib/db/scouters';
import { logSync } from '@/app/lib/db/sync-log';
import { bootstrapConfigured, isAdminPasscode } from '@/app/lib/auth/passcodes';
import { hashPin, pinProblem } from '@/app/lib/auth/pin';
import { startSession } from '@/app/lib/auth/login';
import { bootstrapSchema } from '../schema';

export const dynamic = 'force-dynamic';

/** ADMIN_PASSCODE (server env) creates or recovers an admin account: first setup, or a forgotten admin PIN. */
export async function POST(request: Request) {
    try {
        if (!bootstrapConfigured()) return jsonError('ADMIN_PASSCODE is not configured on the server.', 500);
        const { data, error } = await parseBody(request, bootstrapSchema);
        if (error) return error;
        if (!isAdminPasscode(data.passcode)) {
            await logSync({ kind: 'auth_fail', eventId: null, status: 'error', message: `bootstrap: wrong admin passcode for ${data.username}`, startedAt: new Date().toISOString() });
            return jsonError("That admin passcode didn't work.", 401, { reason: 'bad_passcode' });
        }
        const problem = pinProblem(data.pin, 'admin');
        if (problem) return jsonError(problem, 400, { reason: 'weak_pin' });
        let user = await findForAuth(data.username);
        if (user) await updateScouter(user.id, { role: 'admin', active: true });
        else await createScouter({ name: data.name ?? data.username, username: data.username, role: 'admin', present: false });
        user = (await findForAuth(data.username))!;
        await setPin(user.id, hashPin(data.pin));
        return await startSession(user, data.deviceId, request.headers.get('user-agent'));
    } catch (e) {
        return serverError(e, 'Could not set up the admin account.');
    }
}
