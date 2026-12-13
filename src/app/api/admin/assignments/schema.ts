import { z } from 'zod';

const station = z.enum(['red1', 'red2', 'red3', 'blue1', 'blue2', 'blue3']);

export const generateSchema = z.object({
    eventId: z.number().int().positive(),
    scouterIds: z.array(z.number().int().positive()).min(1).max(100).optional(),
    blockSize: z.number().int().min(1).max(50).default(5),
    breakMinutes: z.number().int().min(5).max(240).default(30),
    skipBreaks: z.boolean().default(false),
    keepStations: z.boolean().default(false),
    fromOrdinal: z.number().int().min(1).default(1),
    includePlayoffs: z.boolean().default(false),
});

export const setSchema = z.object({
    eventId: z.number().int().positive(),
    matchId: z.number().int().positive(),
    station,
    scouterId: z.number().int().positive().nullable(),
});

export const swapSchema = z.object({ aId: z.number().int().positive(), bId: z.number().int().positive() });
export const updateSchema = z.object({ scouterId: z.number().int().positive() });
