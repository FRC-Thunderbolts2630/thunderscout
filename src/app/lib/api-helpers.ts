import { NextResponse } from 'next/server';
import type { ZodType } from 'zod';

/** `{ message, ...extra }` JSON error, same shape as ThunderPick's API. */
export const jsonError = (message: string, status: number, extra?: Record<string, unknown>) =>
    NextResponse.json({ message, ...extra }, { status });

export const readJson = async (request: Request): Promise<unknown> => {
    try {
        return await request.json();
    } catch {
        return undefined;
    }
};

/** Parse the request body with a zod schema; returns the data or a 400 response. */
export async function parseBody<T>(request: Request, schema: ZodType<T>): Promise<{ data: T; error?: never } | { data?: never; error: NextResponse }> {
    const body = await readJson(request);
    const result = schema.safeParse(body);
    if (!result.success) {
        const first = result.error.issues[0];
        const where = first?.path?.length ? ` (${first.path.join('.')})` : '';
        return { error: jsonError(`Invalid request${where}: ${first?.message ?? 'bad input'}`, 400, { reason: 'invalid_input', issues: result.error.issues }) };
    }
    return { data: result.data };
}

// Postgres unique_violation.
export const isUniqueViolation = (error: { code?: string } | null) => error?.code === '23505';

// 500 response; shows the setup error when Supabase env vars are missing, otherwise a generic message.
export const serverError = (e: unknown, fallback: string) => {
    if (e instanceof Error && e.message.startsWith('Supabase is not configured')) return jsonError(e.message, 500);
    console.error(fallback, e);
    return jsonError(fallback, 500);
};

export const intParam = (v: string | null, fallback?: number): number | undefined => {
    if (v === null || v === '') return fallback;
    const n = Number(v);
    return Number.isFinite(n) ? n : fallback;
};
