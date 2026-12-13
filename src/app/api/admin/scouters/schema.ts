import { z } from 'zod';
import { nameSchema, usernameSchema } from '@/app/api/auth/schema';

const role = z.enum(['scouter', 'super_scouter', 'lead', 'strategy', 'admin']);
export const createScouterSchema = z.object({ name: nameSchema, username: usernameSchema.optional(), role: role.default('scouter'), present: z.boolean().optional() });
export const updateScouterSchema = z.object({
    name: nameSchema.optional(),
    username: usernameSchema.optional(),
    role: role.optional(),
    active: z.boolean().optional(),
    present: z.boolean().optional(),
});
export const availabilitySchema = z.object({
    eventId: z.number().int().positive(),
    scouterId: z.number().int().positive(),
    /** Days (YYYY-MM-DD) the scouter is NOT at the event. */
    daysOff: z.array(z.string().date()).max(14),
});
export const rebalanceSchema = z.object({
    eventId: z.number().int().positive(),
    blockSize: z.number().int().min(1).max(20).optional(),
    auto: z.boolean().optional(),
});
