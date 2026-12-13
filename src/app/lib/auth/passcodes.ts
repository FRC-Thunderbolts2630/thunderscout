import 'server-only';
import { createHash, timingSafeEqual } from 'node:crypto';

const digest = (s: string) => createHash('sha256').update(s.normalize('NFKC').trim()).digest();

/** The only shared secret left: it creates or recovers the admin account (login screen → "Set up admin"). */
export function isAdminPasscode(input: string | undefined): boolean {
    const expected = process.env.ADMIN_PASSCODE;
    if (!input || !expected) return false;
    return timingSafeEqual(digest(input), digest(expected));
}
export const bootstrapConfigured = () => Boolean(process.env.ADMIN_PASSCODE);
