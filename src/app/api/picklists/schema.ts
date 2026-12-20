import { z } from 'zod';

/*
 * A saved row is a decision, not data: team, order, previous order (picked / blacklisted) and note
 * values (strings). Numbers never come from the client; limits as in ThunderPick.
 */
const rowSchema = z.object({
    teamNumber: z.number().int().positive().max(99999),
    picklistOrder: z.number().int(),
    _prevPicklistOrder: z.number().int().optional(),
}).catchall(z.string().max(1000));

const computedColumnSchema = z.object({
    name: z.string().trim().min(1).max(100),
    formula: z.string().max(1000),
    type: z.enum(['numeric', 'boolean', 'text']),
    isBlacklist: z.boolean().optional(),
});

export const picklistInputSchema = z.object({
    name: z.string().trim().min(1, 'Name is required').max(200),
    data: z.array(rowSchema).max(2000),
    sortOrder: z.string().max(200),
    sortDirection: z.enum(['asc', 'desc']),
    computedColumns: z.array(computedColumnSchema).max(100),
});

export const picklistUpdateSchema = picklistInputSchema.extend({
    /** Version the client last loaded; the save is refused if someone saved since. */
    version: z.number().int(),
    /** Save even if someone else saved in the meantime. */
    force: z.boolean().optional(),
});

export const uuidSchema = z.string().uuid();
