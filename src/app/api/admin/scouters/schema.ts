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
/** Roster and days for one event: pick scouters (scouterIds + scouting) and/or set one scouter's days off. */
export const availabilitySchema = z.object({
    eventId: z.number().int().positive(),
    scouterIds: z.array(z.number().int().positive()).min(1).max(200).optional(),
    scouting: z.boolean().optional(),
    scouterId: z.number().int().positive().optional(),
    /** Days (YYYY-MM-DD) the scouter is NOT at the event. */
    daysOff: z.array(z.string().date()).max(14).optional(),
    /** One more day off for scouterId (the board's "Not here today"). */
    addDayOff: z.string().date().optional(),
}).refine(v => (v.scouterIds && v.scouting !== undefined) || (v.scouterId && (v.daysOff || v.addDayOff)), { message: 'Send scouterIds + scouting, or scouterId + daysOff / addDayOff' });
export const rebalanceSchema = z.object({
    eventId: z.number().int().positive(),
    blockSize: z.number().int().min(1).max(20).optional(),
    auto: z.boolean().optional(),
    /** Preview only: compute with this block size, write nothing. */
    dryRun: z.boolean().optional(),
    /** The lead's "Create assignments": marks the event so later changes rebuild automatically. */
    create: z.boolean().optional(),
});
export const bulkScoutersSchema = z.object({
    users: z.array(z.object({ name: nameSchema, username: usernameSchema, role })).min(1).max(60),
});
