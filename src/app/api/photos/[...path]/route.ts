import { authErrorResponse, requireSession } from '@/app/lib/auth/session';
import { jsonError, serverError } from '@/app/lib/api-helpers';
import { getSupabase } from '@/app/lib/supabase-server';

export const dynamic = 'force-dynamic';

/** Serve a private pit photo to signed-in users. */
export async function GET(_r: Request, { params }: { params: Promise<{ path: string[] }> }) {
    try {
        await requireSession();
        const path = (await params).path.join('/');
        if (!/^[0-9a-f-]{36}\/[0-9a-f-]{36}\.jpg$/i.test(path)) return jsonError('Not found', 404);
        const { data, error } = await getSupabase().storage.from('pit-photos').download(path);
        if (error || !data) return jsonError('Not found', 404);
        return new Response(data, { headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, max-age=86400' } });
    } catch (e) {
        return authErrorResponse(e) ?? serverError(e, 'Could not load the photo.');
    }
}
