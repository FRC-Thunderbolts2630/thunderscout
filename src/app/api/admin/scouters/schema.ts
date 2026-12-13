import { z } from 'zod';
import { nameSchema } from '@/app/api/auth/schema';

export const createScouterSchema = z.object({ name: nameSchema, isAdmin: z.boolean().optional() });
export const updateScouterSchema = z.object({
    name: nameSchema.optional(),
    active: z.boolean().optional(),
    present: z.boolean().optional(),
    isAdmin: z.boolean().optional(),
});
