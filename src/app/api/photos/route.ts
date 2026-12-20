import { NextResponse } from 'next/server';
import { authErrorResponse, requireSession } from '@/app/lib/auth/session';
import { jsonError, serverError } from '@/app/lib/api-helpers';
import { getSupabase } from '@/app/lib/supabase-server';
import { appendPitPhoto } from '@/app/lib/db/reports';
import { photoUploadSchema } from './schema';

export const dynamic = 'force-dynamic';
const BUCKET = 'pit-photos';
const MAX_BYTES = 4 * 1024 * 1024;

/**
 * multipart: reportId + file (+ photoId, eventId, teamNumber) -> stored at pit-photos/<reportId>/<photoId>.jpg
 * and attached to that team's pit report. Sending the same photo again is safe: same file, same path.
 * `attached: false` means the team has no pit report yet; the phone keeps the photo and retries.
 */
export async function POST(request: Request) {
    try {
        await requireSession();
        const form = await request.formData().catch(() => null);
        const file = form?.get('file');
        const text = (k: string) => { const v = form?.get(k); return typeof v === 'string' && v !== '' ? v : undefined; };
        const parsed = photoUploadSchema.safeParse({ reportId: text('reportId'), photoId: text('photoId'), eventId: text('eventId'), teamNumber: text('teamNumber') });
        if (!parsed.success || !(file instanceof Blob)) return jsonError('reportId and file are required', 400, { reason: 'invalid_input' });
        if (file.size > MAX_BYTES) return jsonError('Photo is too large (max 4 MB)', 413, { reason: 'too_large' });
        const { reportId, photoId, eventId, teamNumber } = parsed.data;
        const path = `${reportId}/${photoId ?? crypto.randomUUID()}.jpg`;
        const { error } = await getSupabase().storage.from(BUCKET).upload(path, file, { contentType: file.type || 'image/jpeg', upsert: !!photoId });
        if (error) throw new Error(`storage: ${error.message}`);
        const attached = eventId !== undefined && teamNumber !== undefined ? await appendPitPhoto(eventId, teamNumber, path) : false;
        return NextResponse.json({ path, attached }, { status: 201 });
    } catch (e) {
        return authErrorResponse(e) ?? serverError(e, 'Could not upload the photo.');
    }
}
