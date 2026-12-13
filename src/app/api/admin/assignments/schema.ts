import { z } from 'zod';

const station = z.enum(['red1', 'red2', 'red3', 'blue1', 'blue2', 'blue3']);

export const setSchema = z.object({
    eventId: z.number().int().positive(),
    matchId: z.number().int().positive(),
    station,
    scouterId: z.number().int().positive().nullable(),
    /** false hands the slot back to automatic assignment. Manual edits default to locked. */
    locked: z.boolean().optional(),
});

export const swapSchema = z.object({ aId: z.number().int().positive(), bId: z.number().int().positive() });
export const updateSchema = z.object({ scouterId: z.number().int().positive() });
