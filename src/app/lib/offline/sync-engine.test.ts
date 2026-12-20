// @vitest-environment node
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from './db';
import { enqueue, pruneSynced, retryAll } from './outbox';
import { syncNow, recoverInterrupted, canUploadRow, resumeAfterSignIn, getSyncState, SYNC_TIMEOUT_MS } from './sync-engine';
import type { MatchReportInput, PitReportInput } from '@/app/lib/types';

const report = (i: number): MatchReportInput => ({
    id: `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`, kind: 'match', eventId: 1, eventKey: 'e', matchKey: `e_qm${i}`, teamNumber: 2630, station: 'red1',
    gameYear: 2026, formVersion: '2026.1', data: {}, flags: [], clientCreatedAt: new Date().toISOString(), clientSubmittedAt: new Date().toISOString(),
});

function memoryStorage() {
    const m = new Map<string, string>();
    return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); }, removeItem: (k: string) => { m.delete(k); } };
}
const signIn = (scouterId: number) => localStorage.setItem('thunderscout_session', JSON.stringify({ scouterId, name: `S${scouterId}`, role: 'scouter' }));

const respond = (status: number, body: unknown) => Promise.resolve(new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } }));

describe('sync engine', () => {
    beforeEach(async () => {
        await db().outbox.clear();
        await db().photos.clear();
        vi.restoreAllMocks();
        vi.stubGlobal('navigator', { onLine: true });
        vi.stubGlobal('localStorage', memoryStorage());
        signIn(99);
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

    it('rows left uploading by a killed tab go back to pending and upload', async () => {
        await enqueue(report(5), 'Q5');
        await db().outbox.update(report(5).id, { status: 'uploading' });
        expect(await recoverInterrupted()).toBe(1);
        vi.stubGlobal('fetch', vi.fn(() => respond(200, { results: [{ id: report(5).id, status: 'ok' }] })));
        await syncNow();
        expect((await db().outbox.get(report(5).id))?.status).toBe('synced');
    });

    it('a request that never answers times out and the row waits for the next try', async () => {
        await enqueue(report(6), 'Q6');
        // Real timers (fake ones stall fake-indexeddb): the request carries an abort signal; we fire it as a timeout would.
        vi.stubGlobal('fetch', vi.fn((_: unknown, init?: RequestInit) => {
            expect(init?.signal).toBeInstanceOf(AbortSignal);
            return Promise.reject(Object.assign(new Error('The operation timed out.'), { name: 'TimeoutError' }));
        }));
        await syncNow();
        const row = await db().outbox.get(report(6).id);
        expect(row?.status).toBe('pending');
        expect(row?.attempts).toBe(1);
        expect(row?.lastError).toMatch(/No answer/);
        expect(SYNC_TIMEOUT_MS).toBeLessThanOrEqual(30_000);
    });

    it('only the author uploads a row; QR relays and old rows go with anyone', async () => {
        signIn(2);
        await enqueue(report(7), 'Q7 by 1', { id: 1, name: 'S1' });
        await enqueue(report(8), 'Q8 by 2', { id: 2, name: 'S2' });
        await enqueue({ ...report(9), source: 'qr', scouter: { id: 3, name: 'S3' } }, 'QR', { id: 3, name: 'S3' });
        await enqueue(report(10), 'legacy');
        const fetchMock = vi.fn((_: unknown, init?: RequestInit) => {
            const ids = (JSON.parse(String(init?.body)) as { reports: { id: string }[] }).reports.map(r => r.id);
            return respond(200, { results: ids.map(id => ({ id, status: 'ok' })) });
        });
        vi.stubGlobal('fetch', fetchMock);
        await syncNow();
        const sent = (JSON.parse(String((fetchMock.mock.calls[0] as unknown[])[1] && ((fetchMock.mock.calls[0] as unknown[])[1] as RequestInit).body)) as { reports: { id: string }[] }).reports.map(r => r.id);
        expect(sent.sort()).toEqual([report(8).id, report(9).id, report(10).id].sort());
        expect((await db().outbox.get(report(7).id))?.status).toBe('pending');
        expect(canUploadRow((await db().outbox.get(report(7).id))!, 1)).toBe(true);
    });

    it('signed out: nothing is sent, and signing in resumes rows parked on 401', async () => {
        localStorage.removeItem('thunderscout_session');
        await enqueue(report(11), 'Q11', { id: 5, name: 'S5' });
        const fetchMock = vi.fn(() => respond(200, { results: [{ id: report(11).id, status: 'ok' }] }));
        vi.stubGlobal('fetch', fetchMock);
        await syncNow();
        expect(fetchMock).not.toHaveBeenCalled();
        await db().outbox.update(report(11).id, { status: 'auth_required' });
        signIn(5);
        await resumeAfterSignIn();
        await vi.waitFor(async () => expect((await db().outbox.get(report(11).id))?.status).toBe('synced'));
    });

    const sentIds = (init?: RequestInit) => (JSON.parse(String(init?.body)) as { reports: { id: string }[] }).reports.map(r => r.id);
    const pit = (i: number): PitReportInput => ({
        id: `00000000-0000-4000-9000-${String(i).padStart(12, '0')}`, kind: 'pit', eventId: 1, eventKey: 'e', teamNumber: 1000 + i, gameYear: 2026, formVersion: '2026.1',
        data: {}, photos: ['other-phone/a.jpg'], clientCreatedAt: new Date().toISOString(), clientSubmittedAt: new Date().toISOString(),
    });

    it('a server hiccup on one report keeps it queued (no manual retry), the others go; it gives up after many tries', async () => {
        await enqueue(report(20), 'Q20'); await enqueue(report(21), 'Q21');
        const fetchMock = vi.fn((_: unknown, init?: RequestInit) => respond(200, { results: sentIds(init).map(id => id === report(20).id ? { id, status: 'rejected', reason: 'server_error', retryable: true } : { id, status: 'ok' }) }));
        vi.stubGlobal('fetch', fetchMock);
        await syncNow();
        expect(fetchMock).toHaveBeenCalledTimes(1); // not resent in a tight loop
        const row = await db().outbox.get(report(20).id);
        expect(row?.status).toBe('pending'); expect(row?.attempts).toBe(1);
        expect((await db().outbox.get(report(21).id))?.status).toBe('synced');
        await db().outbox.update(report(20).id, { attempts: 7 });
        await syncNow();
        expect((await db().outbox.get(report(20).id))?.status).toBe('rejected');
    });

    it('a refused batch is sent one by one: only the bad report is set aside', async () => {
        await enqueue(report(22), 'Q22'); await enqueue(report(23), 'Q23'); await enqueue(report(24), 'Q24');
        vi.stubGlobal('fetch', vi.fn((_: unknown, init?: RequestInit) => {
            const ids = sentIds(init);
            if (ids.length > 1 || ids[0] === report(23).id) return respond(400, { message: 'Invalid request', reason: 'invalid_input' });
            return respond(200, { results: ids.map(id => ({ id, status: 'ok' })) });
        }));
        await syncNow();
        expect((await db().outbox.get(report(22).id))?.status).toBe('synced');
        expect((await db().outbox.get(report(24).id))?.status).toBe('synced');
        const bad = await db().outbox.get(report(23).id);
        expect(bad?.status).toBe('rejected'); expect(bad?.lastError).toBe('Invalid request');
    });

    it('an edit made while the old version uploads stays queued and is sent next', async () => {
        await enqueue(report(25), 'Q25');
        const edited = { ...report(25), data: { edited: true }, clientSubmittedAt: new Date(Date.now() + 1000).toISOString() };
        const bodies: MatchReportInput[] = [];
        vi.stubGlobal('fetch', vi.fn(async (_: unknown, init?: RequestInit) => {
            const sent = (JSON.parse(String(init?.body)) as { reports: MatchReportInput[] }).reports[0];
            bodies.push(sent);
            if (bodies.length === 1) await enqueue(edited, 'Q25');
            return respond(200, { results: [{ id: sent.id, status: 'ok' }] });
        }));
        await syncNow();
        expect(bodies).toHaveLength(2);
        expect(bodies[1].data).toEqual({ edited: true });
        expect((await db().outbox.get(report(25).id))?.status).toBe('synced');
    });

    it('two callers at once make one upload', async () => {
        await enqueue(report(26), 'Q26');
        const fetchMock = vi.fn((_: unknown, init?: RequestInit) => respond(200, { results: sentIds(init).map(id => ({ id, status: 'ok' })) }));
        vi.stubGlobal('fetch', fetchMock);
        await Promise.all([syncNow(), syncNow()]);
        expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it('a storage error does not leave the engine stuck', async () => {
        await enqueue(report(27), 'Q27');
        vi.stubGlobal('fetch', vi.fn((_: unknown, init?: RequestInit) => {
            vi.spyOn(db().outbox, 'where').mockImplementation(() => { throw new Error('QuotaExceededError'); });
            return respond(200, { results: sentIds(init).map(id => ({ id, status: 'ok' })) });
        }));
        await syncNow();
        expect(getSyncState().syncing).toBe(false);
        expect(getSyncState().lastError).toMatch(/Quota/);
        vi.restoreAllMocks();
        await recoverInterrupted();
        vi.stubGlobal('fetch', vi.fn((_: unknown, init?: RequestInit) => respond(200, { results: sentIds(init).map(id => ({ id, status: 'ok' })) })));
        await syncNow();
        expect((await db().outbox.get(report(27).id))?.status).toBe('synced');
    });

    it('a pit report goes first; its photo retries on its own until it is attached', async () => {
        const p = pit(1);
        await enqueue(p, 'Pit 1001');
        await db().photos.add({ id: '00000000-0000-4000-a000-000000000001', reportId: p.id, blob: new Blob(['x']), status: 'pending', createdAt: new Date().toISOString() });
        let photoOk = false;
        const photoCalls: FormData[] = [];
        let reportBody: PitReportInput | null = null;
        vi.stubGlobal('fetch', vi.fn((url: unknown, init?: RequestInit) => {
            if (String(url) === '/api/photos') {
                photoCalls.push(init?.body as FormData);
                return photoOk ? respond(201, { path: `${p.id}/00000000-0000-4000-a000-000000000001.jpg`, attached: true }) : respond(503, { message: 'down' });
            }
            reportBody = (JSON.parse(String(init?.body)) as { reports: PitReportInput[] }).reports[0];
            return respond(200, { results: [{ id: p.id, status: 'ok' }] });
        }));
        await syncNow();
        // The report is in, with the photos the form knew about untouched; the photo still waits.
        expect((await db().outbox.get(p.id))?.status).toBe('synced');
        expect(reportBody!.photos).toEqual(['other-phone/a.jpg']);
        expect((await db().photos.get('00000000-0000-4000-a000-000000000001'))?.status).toBe('pending');
        photoOk = true;
        await syncNow();
        const stored = await db().photos.get('00000000-0000-4000-a000-000000000001');
        expect(stored?.status).toBe('uploaded'); expect(stored?.path).toContain(p.id);
        expect(photoCalls[1].get('photoId')).toBe('00000000-0000-4000-a000-000000000001');
        expect(photoCalls[1].get('teamNumber')).toBe('1001');
        // Nothing left: no more requests.
        const calls = photoCalls.length;
        await syncNow();
        expect(photoCalls).toHaveLength(calls);
    });

    it('old synced rows are pruned, except one whose photo still waits', async () => {
        const old = new Date(Date.now() - 8 * 24 * 3600_000).toISOString();
        await enqueue(report(28), 'Q28'); await enqueue(pit(2), 'Pit 1002');
        await db().outbox.toCollection().modify({ status: 'synced', syncedAt: old });
        await db().photos.add({ id: '00000000-0000-4000-a000-000000000002', reportId: pit(2).id, blob: new Blob(['x']), status: 'pending', createdAt: old });
        await pruneSynced();
        expect(await db().outbox.get(report(28).id)).toBeUndefined();
        expect(await db().outbox.get(pit(2).id)).toBeDefined();
    });
});
