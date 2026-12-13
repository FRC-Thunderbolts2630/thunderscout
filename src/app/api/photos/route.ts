import { NextResponse } from 'next/server';
import { authErrorResponse, requireSession } from '@/app/lib/auth/session';
import { jsonError, serverError } from '@/app/lib/api-helpers';
import { getSupabase } from '@/app/lib/supabase-server';

export const dynamic = 'force-dynamic';
const BUCKET = 'pit-photos';
const MAX_BYTES = 4 * 1024 * 1024;

/** multipart: reportId + file -> stored at pit-photos/<reportId>/<uuid>.jpg */
export async function POST(request: Request) {
    try {
        await requireSession();
        const form = await request.formData();
        const reportId = String(form.get('reportId') ?? '');
        const file = form.get('file');
        if (!/^[0-9a-f-]{36}$/i.test(reportId) || !(file instanceof Blob)) return jsonError('reportId and file are required', 400);
        if (file.size > MAX_BYTES) return jsonError('Photo is too large (max 4 MB)', 413);
        const path = `${reportId}/${crypto.randomUUID()}.jpg`;
        const { error } = await getSupabase().storage.from(BUCKET).upload(path, file, { contentType: file.type || 'image/jpeg', upsert: false });
        if (error) throw new Error(`storage: ${error.message}`);
        return NextResponse.json({ path }, { status: 201 });
    } catch (e) {
        return authErrorResponse(e) ?? serverError(e, 'Could not upload the photo.');
    }
}
