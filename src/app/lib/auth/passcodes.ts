import 'server-only';
import { createHash, timingSafeEqual } from 'node:crypto';

const digest = (s: string) => createHash('sha256').update(s.normalize('NFKC').trim()).digest();

function matches(input: string | undefined, expected: string | undefined): boolean {
    if (!input || !expected) return false;
    return timingSafeEqual(digest(input), digest(expected));
}

export const isTeamPasscode = (input: string | undefined) => matches(input, process.env.TEAM_PASSCODE);
export const isAdminPasscode = (input: string | undefined) => matches(input, process.env.ADMIN_PASSCODE);
export const passcodesConfigured = () => Boolean(process.env.TEAM_PASSCODE && process.env.ADMIN_PASSCODE);
