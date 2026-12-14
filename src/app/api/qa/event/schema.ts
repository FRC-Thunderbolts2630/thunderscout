import { z } from 'zod';

export const qaEventSchema = z.object({ eventId: z.number().int().positive() });
