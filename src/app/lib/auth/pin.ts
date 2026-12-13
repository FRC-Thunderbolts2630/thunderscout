import 'server-only';
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import type { Role } from '@/app/lib/types';
import { isStaff } from './permissions';

export const MAX_ATTEMPTS = 5;
export const LOCK_MINUTES = 5;

export const minPinLength = (role: Role) => (isStaff(role) ? 6 : 4);

/** Returns an error message, or null when the PIN is acceptable for the role. */
export function pinProblem(pin: string, role: Role): string | null {
    if (!/^\d+$/.test(pin)) return 'Use digits only.';
    const min = minPinLength(role);
    if (pin.length < min) return `Use at least ${min} digits.`;
    if (pin.length > 12) return 'Use at most 12 digits.';
    if (/^(\d)\1+$/.test(pin)) return 'Do not repeat one digit.';
    return null;
}

/** scrypt with a per-user salt: `scrypt$<salt>$<hash>` (hex). */
export function hashPin(pin: string): string {
    const salt = randomBytes(16);
    return `scrypt$${salt.toString('hex')}$${scryptSync(pin, salt, 32).toString('hex')}`;
}

export function verifyPin(pin: string, stored: string | null | undefined): boolean {
    if (!stored) return false;
    const [scheme, saltHex, hashHex] = stored.split('$');
    if (scheme !== 'scrypt' || !saltHex || !hashHex) return false;
    const expected = Buffer.from(hashHex, 'hex');
    const actual = scryptSync(pin, Buffer.from(saltHex, 'hex'), expected.length);
    return timingSafeEqual(actual, expected);
}
