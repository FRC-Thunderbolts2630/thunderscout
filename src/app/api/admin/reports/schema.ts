import { z } from 'zod';

export const updateReportSchema = z.object({
    version: z.number().int(),
    data: z.record(z.unknown()).optional(),
    status: z.enum(['submitted', 'flagged', 'void']).optional(),
    flagReason: z.string().max(100).nullable().optional(),
    teamNumber: z.number().int().positive().optional(),
});
