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
/**
 * Who scouts which day (default: every scouter, every day). One of:
 * - `scouterIds` + `scouting`: put on / take off the event (Everyone / Nobody; events without days);
 *   with `scouting: true` their days off are cleared too, so they are here every day.
 * - `scouterId` + `day` + `here`: one cell of the day table.
 * - `scouterId` + `addDayOff`: the board's "Not here today".
 */
export const availabilitySchema = z.object({
    eventId: z.number().int().positive(),
    scouterIds: z.array(z.number().int().positive()).min(1).max(200).optional(),
    scouting: z.boolean().optional(),
    scouterId: z.number().int().positive().optional(),
    day: z.string().date().optional(),
    here: z.boolean().optional(),
    addDayOff: z.string().date().optional(),
}).refine(v => (v.scouterIds && v.scouting !== undefined) || (v.scouterId && ((v.day && v.here !== undefined) || v.addDayOff)),
    { message: 'Send scouterIds + scouting, scouterId + day + here, or scouterId + addDayOff' });
export const rebalanceSchema = z.object({
    eventId: z.number().int().positive(),
    blockSize: z.number().int().min(1).max(20).optional(),
    auto: z.boolean().optional(),
    /** Preview only: compute with this block size, write nothing. */
    dryRun: z.boolean().optional(),
    /** The lead's "Create assignments": marks the event so later changes rebuild automatically. */
    create: z.boolean().optional(),
    /** "Start over": remove the automatic assignments of open matches, back to "not created yet". */
    reset: z.boolean().optional(),
});
export const bulkScoutersSchema = z.object({
    users: z.array(z.object({ name: nameSchema, username: usernameSchema, role })).min(1).max(60),
});
