import { z } from 'zod';

export const eventKeySchema = z.string().trim().regex(/^\d{4}[a-z0-9]+$/i, 'TBA event keys look like 2026isde1').transform(s => s.toLowerCase());

export const createEventSchema = z.discriminatedUnion('source', [
    z.object({
        source: z.literal('tba'),
        key: eventKeySchema,
        setActive: z.boolean().optional(),
    }),
    z.object({
        source: z.literal('manual'),
        name: z.string().trim().min(2).max(120),
        year: z.number().int().min(2020).max(2100),
        startDate: z.string().date().optional(),
        endDate: z.string().date().optional(),
        setActive: z.boolean().optional(),
    }),
    z.object({
        source: z.literal('demo'),
        key: eventKeySchema,
        name: z.string().trim().min(2).max(120).optional(),
        setActive: z.boolean().optional(),
    }),
]);

export const updateEventSchema = z.object({
    name: z.string().trim().min(2).max(120).optional(),
    demoNowOrdinal: z.number().int().min(0).nullable().optional(),
    setActive: z.boolean().optional(),
});

export const syncSchema = z.object({
    eventId: z.number().int().positive(),
    parts: z.array(z.enum(['event', 'teams', 'matches', 'rankings', 'oprs', 'coprs', 'statbotics'])).min(1),
});

export const manualScheduleSchema = z.object({
    /** Tab/comma separated lines: match, red1, red2, red3, blue1, blue2, blue3[, time] */
    text: z.string().min(1).max(200_000),
    replace: z.boolean().optional(),
});

export const settingsSchema = z.object({
    rosterLocked: z.boolean().optional(),
    scoutingOpen: z.boolean().optional(),
    includeFlagged: z.boolean().optional(),
});
