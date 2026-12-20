import { z } from 'zod';

/** Fields of the multipart photo upload (the file itself is checked in the route). */
export const photoUploadSchema = z.object({
    reportId: z.string().uuid(),
    /** The phone's id for the photo: it names the file, so a retry overwrites instead of adding a copy. */
    photoId: z.string().uuid().optional(),
    /** With these the photo is attached to the team's pit report; without them it is only stored. */
    eventId: z.coerce.number().int().positive().optional(),
    teamNumber: z.coerce.number().int().positive().max(99999).optional(),
});
