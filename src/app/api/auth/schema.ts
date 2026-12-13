import { z } from 'zod';

export const nameSchema = z.string().trim().min(2, 'Name is too short').max(40, 'Name is too long')
    .regex(/^[\p{L}\p{N} ._'\-]+$/u, 'Letters, numbers, spaces and . _ \' - only');

export const loginSchema = z.object({
    passcode: z.string().min(1).max(100),
    deviceId: z.string().uuid().optional(),
});

export const sessionSchema = z.object({
    passcode: z.string().min(1).max(100),
    scouterName: nameSchema,
    deviceId: z.string().uuid(),
});

export const elevateSchema = z.object({
    passcode: z.string().min(1).max(100),
});
