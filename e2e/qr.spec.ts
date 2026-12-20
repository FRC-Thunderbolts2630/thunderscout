import { test, expect, type Page, type BrowserContext, type APIRequestContext } from '@playwright/test';
import { apiLogin, loginAs, qaName } from './helpers';
import { seedEvent, type SeededEvent } from './seed';
import { ChunkCollector, parseChunk } from '../src/app/lib/qr/payload';
import type { ReportInput } from '../src/app/lib/types';

/*
 * QR handoff for stadiums with no signal: the scouter's phone shows its unsent reports as QR codes,
 * a lead's phone scans them (here: pastes the code text, which is exactly what the camera reads), keeps
 * them in its own outbox, and shows a confirmation code back. The dev server has no service worker, so
 * pages are opened online and "no signal" is either context.setOffline (UI shows offline) or a blocked
 * /api/reports/batch (uploads fail while navigation still works).
 */

let event: SeededEvent;
test.beforeEach(async ({ request }) => { event = await seedEvent(request, { label: 'qr' }); });

const BATCH = '**/api/reports/batch';
const blockUploads = (page: Page) => page.route(BATCH, r => r.abort('internetdisconnected'));
const allowUploads = (page: Page) => page.unroute(BATCH);

/** Open a slot (online), then submit it as a no-show: the quickest complete report. */
async function submitNoShow(page: Page, match: number, station: string, opts: { offlineAfterOpen?: BrowserContext } = {}) {
    await page.goto(`/scout/slot?m=${event.key}_qm${match}&s=${station}`);
    await expect(page.getByTestId('match-form')).toHaveAttribute('data-stage', 'pregame');
    if (opts.offlineAfterOpen) await opts.offlineAfterOpen.setOffline(true);
    await page.getByRole('button', { name: 'Robot did not show' }).last().click();
    await page.getByRole('button', { name: 'No-show' }).click();
    await expect(page.getByTestId('match-form')).toHaveAttribute('data-stage', 'review');
    await page.getByRole('button', { name: 'Submit report' }).click();
    await expect(page).toHaveURL(/\/scout\/submitted\?report=/);
    return new URL(page.url()).searchParams.get('report')!;
}

/** Every chunk of the QR set shown in `scope` (steps through multi-code sets with Next). */
async function readChunks(page: Page, scope = page.locator('body')): Promise<string[]> {
    const code = scope.getByTestId('qr-chunk').first();
    await expect(code).toHaveAttribute('data-payload', /^TS(ACK)?\|/);
    const total = Number(await code.getAttribute('data-total'));
    const out = new Set<string>();
    for (let i = 0; i < total * 3 && out.size < total; i++) {
        out.add((await code.getAttribute('data-payload'))!);
        if (total > 1) await scope.getByRole('button', { name: 'Next code' }).click();
    }
    expect(out.size).toBe(total);
    return [...out];
}

async function decode(chunks: string[]): Promise<ReportInput[]> {
    const col = new ChunkCollector();
    const parsed = chunks.map(c => parseChunk(c)!);
    for (const c of parsed) col.add(c);
    return col.decode(parsed[0].setId, parsed[0].total);
}

/** The lead "scans" by pasting each code's text into the paste fallback (same text the camera reads). */
async function leadScan(lead: Page, chunks: string[]) {
    const details = lead.locator('details', { hasText: 'Paste code text instead' });
    // `open` is a boolean attribute: present (even as "") means open.
    if ((await details.getAttribute('open')) === null) await details.locator('summary').click();
    for (const c of chunks) {
        await lead.getByLabel('Code text').fill(c);
        await lead.getByRole('button', { name: 'Add', exact: true }).click();
    }
}

async function newLead(browser: import('@playwright/test').Browser) {
    const ctx = await browser.newContext({ viewport: { width: 412, height: 915 } });
    const page = await ctx.newPage();
    await loginAs(page, qaName('lead'), { role: 'lead' });
    await page.goto('/admin/scan');
    await expect(page.getByRole('heading', { name: 'Scan QR handoff' })).toBeVisible();
    return { ctx, page };
}

async function serverReports(request: APIRequestContext, team: number) {
    await apiLogin(request, qaName('checker'), { role: 'lead' });
    const res = await request.get(`/api/reports?event=${event.id}&team=${team}`);
    expect(res.ok()).toBeTruthy();
    return (await res.json()).reports as { id: string; source: string; scouterName: string; matchKey: string }[];
}

/** Put rows straight into the phone's outbox (for sets too big to type in through the form). */
async function injectOutbox(page: Page, rows: { id: string; report: ReportInput; label: string; scouterId?: number; scouterName?: string }[]) {
    await page.evaluate(async items => {
        const db = await new Promise<IDBDatabase>((res, rej) => { const r = indexedDB.open('thunderscout'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
        await new Promise<void>((res, rej) => {
            const tx = db.transaction('outbox', 'readwrite');
            for (const it of items) tx.objectStore('outbox').put({ ...it, kind: it.report.kind, eventId: it.report.eventId, status: 'pending', attempts: 0, createdAt: new Date().toISOString() });
            tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error);
        });
        db.close();
    }, rows);
}

test.describe('QR handoff', () => {
    test('generate: an unsent report shows as a QR code with no signal', async ({ page, context }) => {
        await loginAs(page, qaName('scouter'));
        await blockUploads(page);
        const id = await submitNoShow(page, 1, 'red1');
        await page.goto('/uploads');
        await context.setOffline(true);
        await expect(page.getByTestId('offline-handoff')).toBeVisible();
        await page.locator(`[data-report="${id}"]`).getByRole('button', { name: 'Show as QR code' }).click();
        const dialog = page.getByRole('dialog', { name: 'Hand off by QR code' });
        const chunks = await readChunks(page, dialog);
        expect(chunks).toHaveLength(1);
        const [r] = await decode(chunks);
        expect(r.id).toBe(id);
        expect(r.source).toBe('qr');
        expect(r.scouter?.name).toMatch(/__qa__ scouter/);
        await context.setOffline(false);
    });

    test('generate: a big set becomes several codes that cycle, with prev/next', async ({ page }) => {
        const name = qaName('scouter');
        await loginAs(page, name);
        await blockUploads(page);
        await page.goto('/uploads');
        // 40 reports with long, varied notes: far more than one code holds.
        const rows = Array.from({ length: 40 }, (_, i) => {
            const id = crypto.randomUUID();
            const report = {
                id, kind: 'match', eventId: event.id, eventKey: event.key, matchKey: `${event.key}_qm${(i % 8) + 1}`, teamNumber: 2630, station: 'red1', gameYear: 2026, formVersion: '2026.1',
                data: { notes: Array.from({ length: 12 }, () => Math.random().toString(36).slice(2)).join(' ') }, flags: [], clientCreatedAt: new Date().toISOString(), clientSubmittedAt: new Date().toISOString(),
            } as ReportInput;
            return { id, report, label: `Q${i}` };
        });
        await injectOutbox(page, rows);
        await page.reload();
        await page.getByRole('button', { name: 'More actions' }).click();
        await page.getByRole('menuitem', { name: 'Show all as QR code' }).click();
        const dialog = page.getByRole('dialog', { name: 'Hand off by QR code' });
        const code = dialog.getByTestId('qr-chunk');
        await expect(code).toHaveAttribute('data-total', /^[2-9]|\d\d/);
        await expect(dialog.getByText(/Code 1 of \d+ · cycling/)).toBeVisible();
        // Cycles by itself.
        await expect(code).toHaveAttribute('data-index', '1', { timeout: 4000 });
        const chunks = await readChunks(page, dialog);
        await expect(dialog.getByText('· cycling')).toHaveCount(0); // manual stepping stops the cycle
        const decoded = await decode(chunks);
        expect(decoded.map(r => r.id).sort()).toEqual(rows.map(r => r.id).sort());
    });

    test('generate later: after a reload, the QR is made from what the phone saved (no screenshot needed)', async ({ page, context }) => {
        await loginAs(page, qaName('scouter'));
        await blockUploads(page);
        const id = await submitNoShow(page, 2, 'blue1');
        await page.goto('/');
        await page.reload();
        await page.goto('/uploads');
        await context.setOffline(true);
        await page.locator(`[data-report="${id}"]`).getByRole('button', { name: 'Show as QR code' }).click();
        const [r] = await decode(await readChunks(page, page.getByRole('dialog')));
        expect(r.id).toBe(id);
        expect(r.kind).toBe('match');
        expect((r as { matchKey: string }).matchKey).toBe(`${event.key}_qm2`);
        expect((r.data as { noShow?: boolean }).noShow ?? true).toBeTruthy();
        await context.setOffline(false);
    });

    test('shown automatically: submitting with no signal shows the QR on the Saved screen @phone', async ({ page, context }) => {
        await loginAs(page, qaName('scouter'));
        await submitNoShow(page, 3, 'red2', { offlineAfterOpen: context });
        const inline = page.getByTestId('inline-qr');
        await expect(inline).toBeVisible();
        await expect(inline.getByTestId('qr-chunk')).toHaveAttribute('data-payload', /^TS\|/);
        await expect(page.getByTestId('sync-status')).toHaveText(/will send when online/i);
        await context.setOffline(false);
        await expect(page.getByTestId('sync-status')).toHaveText(/Synced/, { timeout: 20_000 });
        await expect(inline).toHaveCount(0);
    });

    test('shown automatically: with signal but a stuck upload, the QR appears after a short wait', async ({ page }) => {
        await loginAs(page, qaName('scouter'));
        await blockUploads(page);
        await submitNoShow(page, 4, 'red1');
        await expect(page.getByTestId('inline-qr')).toBeVisible({ timeout: 15_000 });
    });

    test('home card: unsent reports offer "Show QR for a lead"', async ({ page }) => {
        await loginAs(page, qaName('scouter'));
        await blockUploads(page);
        await submitNoShow(page, 1, 'blue2');
        await page.goto('/');
        const card = page.getByTestId('unsent-card');
        await expect(card).toContainText('1 report');
        await card.getByRole('button', { name: 'Show QR for a lead' }).click();
        await expect(page.getByRole('dialog', { name: 'Hand off by QR code' }).getByTestId('qr-chunk')).toBeVisible();
    });

    test('scan: the lead receives, stores and confirms; the scouter sees "Lead has it"; the server ends with one report', async ({ page, context, browser, request }) => {
        const scouter = qaName('scouter');
        await loginAs(page, scouter);
        const id = await submitNoShow(page, 2, 'red3', { offlineAfterOpen: context });
        const chunks = await readChunks(page, page.getByTestId('inline-qr'));

        const lead = await newLead(browser);
        await leadScan(lead.page, chunks);
        await expect(lead.page.getByTestId('received-count')).toHaveText('1 report');
        await expect(lead.page.getByTestId('received-item').first()).toContainText(scouter);
        // The lead has signal here: it uploads, credited to the scouter, as a QR relay.
        await expect(lead.page.getByTestId('received-item').first()).toHaveAttribute('data-status', 'synced', { timeout: 20_000 });
        const ack = await readChunks(lead.page, lead.page.getByTestId('ack-card'));

        // Scouter scans the confirmation (still no signal).
        await page.getByTestId('inline-qr').getByRole('button', { name: "Scan lead's confirmation" }).click();
        const dialog = page.getByRole('dialog', { name: 'Hand off by QR code' });
        await dialog.locator('summary', { hasText: 'Paste code text instead' }).click();
        await dialog.getByLabel('Confirmation text').fill(ack[0]);
        await dialog.getByRole('button', { name: 'Add', exact: true }).click();
        await expect(page.getByTestId('sync-status')).toHaveText(/Lead has it/);

        // Back in signal: the scouter's copy uploads as a duplicate and turns Synced.
        await context.setOffline(false);
        await expect(page.getByTestId('sync-status')).toHaveText(/Synced/, { timeout: 20_000 });
        const reports = (await serverReports(request, 1577)).filter(r => r.id === id); // qm2 red3 in fixtures/schedule.tsv
        expect(reports).toHaveLength(1);
        expect(reports[0].source).toBe('qr');
        expect(reports[0].scouterName).toBe(scouter);
        await lead.ctx.close();
    });

    test('scan offline: the lead keeps scanned reports through a reload and sends them later', async ({ page, browser, request }) => {
        const scouter = qaName('scouter');
        await loginAs(page, scouter);
        await blockUploads(page);
        const id = await submitNoShow(page, 3, 'blue3');
        await page.goto('/uploads');
        await page.locator(`[data-report="${id}"]`).getByRole('button', { name: 'Show as QR code' }).click();
        const chunks = await readChunks(page, page.getByRole('dialog'));

        const lead = await newLead(browser);
        await blockUploads(lead.page); // the lead is inside too
        await leadScan(lead.page, chunks);
        await expect(lead.page.getByTestId('received-item')).toHaveAttribute('data-status', /pending|uploading/);
        await lead.page.reload();
        await expect(lead.page.getByTestId('received-item')).toHaveCount(1);
        await allowUploads(lead.page);
        // The sync engine's own retry may get there first; otherwise the lead taps Send now.
        await lead.page.getByRole('button', { name: 'Send now' }).click({ timeout: 3000 }).catch(() => {});
        await expect(lead.page.getByTestId('received-item')).toHaveAttribute('data-status', 'synced', { timeout: 20_000 });
        expect((await serverReports(request, 4744)).filter(r => r.id === id)).toHaveLength(1);
        await lead.ctx.close();
    });

    test('scan: a partial set stores nothing, and text that is not a report code is refused', async ({ page, browser }) => {
        await loginAs(page, qaName('scouter'));
        await page.goto('/uploads');
        const rows = Array.from({ length: 40 }, () => {
            const id = crypto.randomUUID();
            return { id, label: 'x', report: { id, kind: 'match', eventId: event.id, eventKey: event.key, matchKey: `${event.key}_qm1`, teamNumber: 2630, station: 'red1', gameYear: 2026, formVersion: '2026.1', data: { notes: Array.from({ length: 12 }, () => Math.random().toString(36).slice(2)).join(' ') }, flags: [], clientCreatedAt: new Date().toISOString(), clientSubmittedAt: new Date().toISOString() } as ReportInput };
        });
        await blockUploads(page);
        await injectOutbox(page, rows);
        await page.reload();
        await page.getByRole('button', { name: 'More actions' }).click();
        await page.getByRole('menuitem', { name: 'Show all as QR code' }).click();
        const chunks = await readChunks(page, page.getByRole('dialog'));
        expect(chunks.length).toBeGreaterThan(1);

        const lead = await newLead(browser);
        await leadScan(lead.page, [chunks[0]]);
        await expect(lead.page.getByTestId('scan-progress')).toContainText(`Code 1 of ${chunks.length}`);
        await expect(lead.page.getByTestId('received-count')).toHaveText('0 reports');
        await leadScan(lead.page, ['https://example.com/not-a-report']);
        await expect(lead.page.getByText('That is not a ThunderScout report code.')).toBeVisible();
        await expect(lead.page.getByTestId('received-count')).toHaveText('0 reports');
        await lead.ctx.close();
    });

    test('a scouter cannot relay QR reports for someone else', async ({ request }) => {
        await apiLogin(request, qaName('scouter'));
        const id = crypto.randomUUID();
        const now = new Date().toISOString();
        const res = await request.post('/api/reports/batch', { data: { reports: [{
            id, kind: 'match', eventId: event.id, eventKey: event.key, matchKey: `${event.key}_qm1`, teamNumber: 2630, station: 'red1', gameYear: 2026, formVersion: '2026.1',
            data: { noShow: true }, flags: [], clientCreatedAt: now, clientSubmittedAt: now, source: 'qr', scouter: { id: 1, name: 'someone' },
        }] } });
        expect(res.ok()).toBeTruthy();
        const { results } = await res.json();
        expect(results[0]).toMatchObject({ id, status: 'rejected', reason: 'qr_requires_lead' });
    });

    test('pit reports from two phones: photos are only added, and an older report never replaces a newer one', async ({ request }) => {
        await apiLogin(request, qaName('scouter'));
        const pit = (at: number, notes: string, photos: string[]) => ({
            id: crypto.randomUUID(), kind: 'pit', eventId: event.id, eventKey: event.key, teamNumber: 2630, gameYear: 2026, formVersion: '2026.1',
            data: { notes }, photos, clientCreatedAt: new Date(at).toISOString(), clientSubmittedAt: new Date(at).toISOString(),
        });
        const send = async (r: ReturnType<typeof pit>) => (await (await request.post('/api/reports/batch', { data: { reports: [r] } })).json()).results[0] as { status: string };
        const stored = async () => (await (await request.get(`/api/pit?event=${event.id}&team=2630`)).json()).report as { data: { notes: string }; photos: string[] };
        const t = Date.now();

        expect((await send(pit(t - 60_000, 'first phone', ['a/1.jpg']))).status).toBe('ok');
        // A phone that was offline since before that report uploads late: nothing changes.
        expect((await send(pit(t - 120_000, 'stale phone', ['b/2.jpg']))).status).toBe('duplicate');
        expect(await stored()).toMatchObject({ data: { notes: 'first phone' }, photos: ['a/1.jpg'] });
        // A newer report from a phone that never saw the first photo: answers replaced, photos kept.
        expect((await send(pit(t, 'second phone', ['c/3.jpg']))).status).toBe('ok');
        const now = await stored();
        expect(now.data.notes).toBe('second phone');
        expect(now.photos.sort()).toEqual(['a/1.jpg', 'c/3.jpg']);
    });

    test('pit report by QR leaves photos on the phone', async ({ page }) => {
        await loginAs(page, qaName('scouter'));
        await blockUploads(page);
        await page.goto('/pit/team?t=2630');
        await page.getByRole('button', { name: 'Save pit report' }).click();
        await expect(page).toHaveURL(/\/pit$/);
        await page.goto('/uploads');
        await page.getByTestId('outbox-item').filter({ hasText: 'Pit · 2630' }).getByRole('button', { name: 'Show as QR code' }).click();
        const [r] = await decode(await readChunks(page, page.getByRole('dialog')));
        expect(r.kind).toBe('pit');
        expect((r as { photos: string[] }).photos).toEqual([]);
    });

    test('shared phone: reports stay with their author; signing out warns first', async ({ page }) => {
        const a = qaName('scouter a');
        await loginAs(page, a);
        await blockUploads(page);
        const id = await submitNoShow(page, 4, 'blue1');
        await page.goto('/settings');
        await page.getByRole('button', { name: 'Sign out' }).click();
        await expect(page.getByRole('alertdialog').or(page.getByRole('dialog'))).toContainText('1 report is not sent yet');
        await page.getByRole('button', { name: 'Sign out' }).last().click();
        await expect(page).toHaveURL(/\/login/);

        await allowUploads(page);
        await loginAs(page, qaName('scouter b'));
        await page.goto('/uploads');
        const row = page.locator(`[data-report="${id}"]`);
        await expect(row.getByTestId('foreign-owner')).toContainText(a);
        await page.waitForTimeout(3000); // give the sync engine its chance: it must skip A's row
        await expect(row).toHaveAttribute('data-status', 'pending');
    });
});
