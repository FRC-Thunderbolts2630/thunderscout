// @vitest-environment node
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from './db';
import { enqueue, retryAll } from './outbox';
import { syncNow } from './sync-engine';
import type { MatchReportInput } from '@/app/lib/types';

const report = (i: number): MatchReportInput => ({
    id: `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`, kind: 'match', eventId: 1, eventKey: 'e', matchKey: `e_qm${i}`, teamNumber: 2630, station: 'red1',
    gameYear: 2026, formVersion: '2026.1', data: {}, flags: [], clientCreatedAt: new Date().toISOString(), clientSubmittedAt: new Date().toISOString(),
});

const respond = (status: number, body: unknown) => Promise.resolve(new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } }));

describe('sync engine', () => {
    beforeEach(async () => {
        await db().outbox.clear();
        vi.stubGlobal('navigator', { onLine: true });
    });

    it('uploads pending reports and marks them synced; rejected rows need attention', async () => {
        await enqueue(report(1), 'Q1'); await enqueue(report(2), 'Q2');
        const fetchMock = vi.fn(() => respond(200, { results: [{ id: report(1).id, status: 'ok' }, { id: report(2).id, status: 'rejected', reason: 'invalid_answers' }] }));
        vi.stubGlobal('fetch', fetchMock);
        await syncNow();
        expect(fetchMock).toHaveBeenCalledTimes(1);
        expect((await db().outbox.get(report(1).id))?.status).toBe('synced');
        const r2 = await db().outbox.get(report(2).id);
        expect(r2?.status).toBe('rejected'); expect(r2?.lastError).toBe('invalid_answers');
        await retryAll();
        expect((await db().outbox.get(report(2).id))?.status).toBe('pending');
    });

    it('keeps the queue on network errors and holds on 401', async () => {
        await enqueue(report(3), 'Q3');
        vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new TypeError('offline'))));
        await syncNow();
        expect((await db().outbox.get(report(3).id))?.status).toBe('pending');
        expect((await db().outbox.get(report(3).id))?.attempts).toBe(1);
        vi.stubGlobal('fetch', vi.fn(() => respond(401, { message: 'Sign in first.' })));
        await syncNow();
        expect((await db().outbox.get(report(3).id))?.status).toBe('auth_required');
    });

    it('resending the same id is idempotent (duplicate counts as synced)', async () => {
        await enqueue(report(4), 'Q4');
        vi.stubGlobal('fetch', vi.fn(() => respond(200, { results: [{ id: report(4).id, status: 'duplicate' }] })));
        await syncNow();
        expect((await db().outbox.get(report(4).id))?.status).toBe('synced');
    });
});
