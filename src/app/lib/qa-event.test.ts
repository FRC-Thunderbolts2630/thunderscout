import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
const cookieValue = { v: undefined as string | undefined };
vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => (cookieValue.v === undefined ? undefined : { value: cookieValue.v }) }) }));
const events: Record<number, { key: string; name: string }> = { 7: { key: '__qa__-event', name: '__qa__ event' }, 36: { key: 'demo-2026isios', name: 'Demo' } };
vi.mock('@/app/lib/supabase-server', () => ({
    getSupabase: () => ({ from: () => ({ select: () => ({ eq: (_c: string, id: number) => ({ maybeSingle: async () => ({ data: events[id] ?? null }) }) }) }) }),
}));

const { qaActiveEventOverride } = await import('./qa-event');

describe('per-test active event (ts_qa_event cookie)', () => {
    afterEach(() => { cookieValue.v = undefined; vi.unstubAllEnvs(); });

    it('uses the cookie for a __qa__ event outside production', async () => {
        vi.stubEnv('NODE_ENV', 'development');
        cookieValue.v = '7';
        expect(await qaActiveEventOverride()).toBe(7);
    });

    it('ignores real events, junk values and a missing cookie', async () => {
        vi.stubEnv('NODE_ENV', 'development');
        cookieValue.v = '36';
        expect(await qaActiveEventOverride()).toBeNull();
        cookieValue.v = 'abc';
        expect(await qaActiveEventOverride()).toBeNull();
        cookieValue.v = undefined;
        expect(await qaActiveEventOverride()).toBeNull();
    });

    it('never applies in production (unless QA_MODE=1)', async () => {
        vi.stubEnv('NODE_ENV', 'production');
        cookieValue.v = '7';
        expect(await qaActiveEventOverride()).toBeNull();
        vi.stubEnv('QA_MODE', '1');
        expect(await qaActiveEventOverride()).toBe(7);
    });
});
