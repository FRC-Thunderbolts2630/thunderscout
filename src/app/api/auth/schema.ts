import { z } from 'zod';

export const nameSchema = z.string().trim().min(2, 'Name is too short').max(40, 'Name is too long')
    .regex(/^[\p{L}\p{N} ._'\-]+$/u, 'Letters, numbers, spaces and . _ \' - only');
export const usernameSchema = z.string().trim().toLowerCase().min(2, 'Username is too short').max(32, 'Username is too long')
    .regex(/^[a-z0-9._-]+$/, 'Lowercase letters, numbers and . _ - only');
const pin = z.string().regex(/^\d{4,12}$/, 'PIN is 4 to 12 digits');
const deviceId = z.string().uuid();

export const loginSchema = z.object({ username: usernameSchema, pin: pin.optional(), deviceId });
export const setPinSchema = z.object({ username: usernameSchema.optional(), currentPin: pin.optional(), newPin: pin, deviceId: deviceId.optional() });
export const bootstrapSchema = z.object({ passcode: z.string().min(1).max(100), username: usernameSchema, name: nameSchema.optional(), pin, deviceId });
