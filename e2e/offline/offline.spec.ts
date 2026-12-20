import { test, expect, type Page, type BrowserContext } from '@playwright/test';
import { loginAs, qaName } from '../helpers';
import { seedEvent, type SeededEvent } from '../seed';

/*
 * Stadium with no signal, against a production build with the real service worker
 * (playwright.offline.config.ts). Each test gets the phone ready while online, cuts the network with
 * context.setOffline(true) and checks that scouting, saving, QR handoff and later upload all work.
 */

let event: SeededEvent;
test.beforeEach(async ({ request }) => { event = await seedEvent(request, { label: 'offline' }); });

/** Uploads are blocked on the context, not the page: the service worker uploads too (Background Sync). */
const BATCH = '**/api/reports/batch';

/** Wait until the service worker controls the page and the scouting pages are stored for offline use. */
async function waitForOfflineReady(page: Page, opts: { scouterHome?: boolean } = { scouterHome: true }) {
    await page.waitForFunction(() => !!navigator.serviceWorker?.controller, null, { timeout: 60_000 });
    await page.waitForFunction(() => !!localStorage.getItem('thunderscout_warmed_at'), null, { timeout: 60_000 });
    // The schedule is saved on the phone once Home has loaded it.
    await page.waitForFunction(async () => {
        const db = await new Promise<IDBDatabase>((res, rej) => { const r = indexedDB.open('thunderscout'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
        try {
            if (!db.objectStoreNames.contains('bundles')) return false;
            return await new Promise<boolean>(res => { const q = db.transaction('bundles').objectStore('bundles').get('active'); q.onsuccess = () => res(!!q.result); q.onerror = () => res(false); });
        } finally { db.close(); }
    }, null, { timeout: 30_000 });
    // The "Ready to scout offline" line is on the scouter home (a lead's home is the scouting board).
    if (opts.scouterHome) await expect(page.getByTestId('offline-ready')).toHaveAttribute('data-ready', 'true');
}

async function readyScouter(page: Page, role: 'scouter' | 'lead' = 'scouter') {
    await loginAs(page, qaName(role), { role });
    await page.goto('/');
    await waitForOfflineReady(page, { scouterHome: role === 'scouter' });
}

const slotUrl = (match: number, station: string) => `/scout/slot?m=${event.key}_qm${match}&s=${station}`;

/** The service worker's last resort is public/offline.html ("ThunderScout · offline"): it must never be needed. */
async function expectNotOfflinePage(page: Page) {
    await expect(page).not.toHaveTitle('ThunderScout · offline');
    await expect(page.locator('main, [data-testid="match-form"], h1').first()).toBeVisible();
}

/** No-show: the quickest complete report. */
async function submitNoShow(page: Page) {
    await expect(page.getByTestId('match-form')).toHaveAttribute('data-stage', 'pregame');
    await page.getByRole('button', { name: 'Robot did not show' }).last().click();
    await page.getByRole('button', { name: 'No-show' }).click();
    await page.getByRole('button', { name: 'Submit report' }).click();
    await expect(page).toHaveURL(/\/scout\/submitted\?report=/);
    return new URL(page.url()).searchParams.get('report')!;
}

async function setRowStatus(page: Page, id: string, status: string) {
    await page.evaluate(async ([id, status]) => {
        const db = await new Promise<IDBDatabase>((res, rej) => { const r = indexedDB.open('thunderscout'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
        await new Promise<void>((res, rej) => {
            const store = db.transaction('outbox', 'readwrite').objectStore('outbox');
            const g = store.get(id);
            g.onsuccess = () => { const p = store.put({ ...g.result, status }); p.onsuccess = () => res(); p.onerror = () => rej(p.error); };
            g.onerror = () => rej(g.error);
        });
        db.close();
    }, [id, status] as const);
}

const online = (ctx: BrowserContext) => ctx.setOffline(false);
const offline = (ctx: BrowserContext) => ctx.setOffline(true);

test.describe('no signal in the stadium (production build + service worker)', () => {
    test('a slot never opened before opens offline, is scouted and saved, and uploads later @phone', async ({ page, context }) => {
        await readyScouter(page);
        await offline(context);
        await page.goto(slotUrl(3, 'blue2'));
        await expectNotOfflinePage(page);
        const id = await submitNoShow(page);
        await expect(page.getByTestId('sync-status')).toHaveText(/will send when online/i);
        await expect(page.getByTestId('inline-qr')).toBeVisible();

        await online(context);
        await expect(page.getByTestId('sync-status')).toHaveText(/Synced/, { timeout: 30_000 });
        await page.goto('/uploads');
        await expect(page.locator(`[data-report="${id}"]`)).toHaveAttribute('data-status', 'synced');
    });

    test('cold reloads with no signal: home, uploads, a slot and a pit page all open; the outbox survives', async ({ page, context }) => {
        await readyScouter(page);
        await offline(context);
        await page.goto(slotUrl(2, 'red1'));
        const id = await submitNoShow(page);

        for (const path of ['/', '/uploads', slotUrl(4, 'blue3'), '/pit/team?t=4590', '/scout']) {
            await page.goto(path);
            await expectNotOfflinePage(page);
        }
        await page.goto('/uploads');
        await expect(page.locator(`[data-report="${id}"]`)).toHaveAttribute('data-status', 'pending');
        await page.goto('/pit/team?t=4590');
        await expect(page.getByRole('button', { name: /Save/ }).first()).toBeVisible();
        await online(context);
    });

    test('QR made later: submit offline, reload offline, then show the QR from Uploads', async ({ page, context }) => {
        await readyScouter(page);
        await offline(context);
        await page.goto(slotUrl(1, 'blue1'));
        const id = await submitNoShow(page);
        await page.reload();
        await page.goto('/uploads');
        await page.locator(`[data-report="${id}"]`).getByRole('button', { name: 'Show as QR code' }).click();
        await expect(page.getByRole('dialog').getByTestId('qr-chunk')).toHaveAttribute('data-payload', /^TS\|/);
        await online(context);
    });

    test('an upload cut off mid-way (tab killed) is retried after the app opens again', async ({ page, context }) => {
        await readyScouter(page);
        await context.route(BATCH, r => r.abort('internetdisconnected'));
        await page.goto(slotUrl(4, 'red2'));
        const id = await submitNoShow(page);
        await setRowStatus(page, id, 'uploading');
        await context.unroute(BATCH);
        await page.goto('/uploads');
        await expect(page.locator(`[data-report="${id}"]`)).toHaveAttribute('data-status', 'synced', { timeout: 30_000 });
    });

    test('one bar of signal: a request that never answers times out instead of blocking sync', async ({ page, context }) => {
        await readyScouter(page);
        await context.route(BATCH, () => { /* never answer */ });
        await page.goto(slotUrl(3, 'red3'));
        const id = await submitNoShow(page);
        await page.goto('/uploads');
        const row = page.locator(`[data-report="${id}"]`);
        await expect(row).toContainText('No answer from the server', { timeout: 40_000 });
        // Still on the phone: waiting, or being tried again (the service worker retries right after the page).
        await expect(row).toHaveAttribute('data-status', /pending|uploading/);
        await context.unroute(BATCH);
        await page.reload();
        await expect(row).toHaveAttribute('data-status', 'synced', { timeout: 40_000 });
    });

    test('lead scanner opens with no signal and keeps scanned reports until there is signal', async ({ page, context, browser }) => {
        // Scouter makes a report and its QR text (uploads blocked so it stays on the phone).
        await readyScouter(page);
        await context.route(BATCH, r => r.abort('internetdisconnected'));
        await page.goto(slotUrl(2, 'blue3'));
        const id = await submitNoShow(page);
        await page.goto('/uploads');
        await page.locator(`[data-report="${id}"]`).getByRole('button', { name: 'Show as QR code' }).click();
        const chunk = await page.getByRole('dialog').getByTestId('qr-chunk').getAttribute('data-payload');

        const leadCtx = await browser.newContext({ serviceWorkers: 'allow' });
        const lead = await leadCtx.newPage();
        await readyScouter(lead, 'lead');
        await leadCtx.setOffline(true);
        await lead.goto('/admin/scan');
        await expect(lead.getByRole('heading', { name: 'Scan QR handoff' })).toBeVisible();
        await lead.locator('summary', { hasText: 'Paste code text instead' }).click();
        await lead.getByLabel('Code text').fill(chunk!);
        await lead.getByRole('button', { name: 'Add', exact: true }).click();
        await expect(lead.getByTestId('received-item')).toHaveAttribute('data-status', 'pending');
        await expect(lead.getByTestId('ack-card').getByTestId('qr-chunk')).toHaveAttribute('data-payload', /^TSACK\|/);
        await lead.reload();
        await expect(lead.getByTestId('received-item')).toHaveCount(1);
        await leadCtx.setOffline(false);
        await expect(lead.getByTestId('received-item')).toHaveAttribute('data-status', 'synced', { timeout: 30_000 });
        await leadCtx.close();
        await context.setOffline(false);
    });

    test('a match already submitted opens with its answers; submitting again sends one edited report @phone', async ({ page, context }) => {
        await readyScouter(page);
        await offline(context);
        await page.goto(slotUrl(1, 'red2'));
        const id = await submitNoShow(page);

        // Opening the slot again must not start from zero (a blank submit would replace the report).
        await page.goto(slotUrl(1, 'red2'));
        await expect(page.getByTestId('editing-submitted')).toBeVisible();
        // A no-show skips the scoring stages: pregame -> after the match -> review.
        await page.getByRole('button', { name: 'Next: Auto' }).click();
        await expect(page.getByTestId('match-form')).toHaveAttribute('data-stage', 'post');
        await page.getByRole('button', { name: 'Next: Review' }).click();
        await page.getByRole('button', { name: 'Submit report' }).click();
        await expect(page).toHaveURL(new RegExp(`/scout/submitted\\?report=${id}`));

        await online(context);
        await page.goto('/uploads');
        await expect(page.getByTestId('outbox-item')).toHaveCount(1);
        await expect(page.locator(`[data-report="${id}"]`)).toHaveAttribute('data-status', 'synced', { timeout: 30_000 });
    });

    test('a match left half-way comes back with its taps when the slot is opened again', async ({ page, context }) => {
        await readyScouter(page);
        await offline(context);
        await page.goto(slotUrl(2, 'red2'));
        await expect(page.getByTestId('match-form')).toHaveAttribute('data-stage', 'pregame');
        await page.getByRole('button', { name: 'Robot did not show' }).last().click();
        await page.getByRole('button', { name: 'No-show' }).click();
        // Leaving the app writes the draft at once (a phone may kill the tab in the background).
        await page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
        await page.waitForFunction(async () => {
            const db = await new Promise<IDBDatabase>((res, rej) => { const r = indexedDB.open('thunderscout'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
            try { return await new Promise<boolean>(res => { const q = db.transaction('drafts').objectStore('drafts').count(); q.onsuccess = () => res(q.result > 0); q.onerror = () => res(false); }); }
            finally { db.close(); }
        });
        await page.goto(slotUrl(2, 'red2'));
        await expect(page.getByText('No-show').first()).toBeVisible();
        await expect(page.getByTestId('match-form')).toHaveAttribute('data-stage', 'review');
        await online(context);
    });

    test('the phone refuses to store the report: the scouter is told, gets a QR code, and can try again', async ({ page, context }) => {
        await readyScouter(page);
        await offline(context);
        await page.goto(slotUrl(3, 'red1'));
        await expect(page.getByTestId('match-form')).toHaveAttribute('data-stage', 'pregame');
        // Storage full: every write to the outbox fails.
        await page.evaluate(() => {
            const w = window as unknown as { __put?: typeof IDBObjectStore.prototype.put };
            w.__put = IDBObjectStore.prototype.put;
            IDBObjectStore.prototype.put = function (this: IDBObjectStore, ...args: Parameters<IDBObjectStore['put']>) {
                if (this.name === 'outbox') throw new DOMException('full', 'QuotaExceededError');
                return w.__put!.apply(this, args);
            };
        });
        await page.getByRole('button', { name: 'Robot did not show' }).last().click();
        await page.getByRole('button', { name: 'No-show' }).click();
        await page.getByRole('button', { name: 'Submit report' }).click();
        const sheet = page.getByRole('dialog', { name: 'Could not save on this phone' });
        await expect(sheet.getByTestId('qr-chunk')).toHaveAttribute('data-payload', /^TS\|/);
        await expect(page).not.toHaveURL(/\/scout\/submitted/);

        await page.evaluate(() => { const w = window as unknown as { __put: typeof IDBObjectStore.prototype.put }; IDBObjectStore.prototype.put = w.__put; });
        await sheet.getByRole('button', { name: 'Try again' }).click();
        await expect(page).toHaveURL(/\/scout\/submitted\?report=/);
        await online(context);
    });

    test('app closed: the service worker sends the report when the network is back', async ({ page, context, baseURL }) => {
        await readyScouter(page);
        await offline(context);
        await page.goto(slotUrl(4, 'blue1'));
        const id = await submitNoShow(page);
        await page.close();

        // Only a static page of the site stays open: no app code, so only the service worker can upload.
        const idle = await context.newPage();
        await online(context);
        await idle.goto('/offline.html');
        const cdp = await context.newCDPSession(idle);
        const registrationId = new Promise<string>(resolve => {
            cdp.on('ServiceWorker.workerRegistrationUpdated', e => { const r = e.registrations.find(x => !x.isDeleted); if (r) resolve(r.registrationId); });
        });
        await cdp.send('ServiceWorker.enable');
        // What the browser does by itself when the connection returns (Background Sync).
        await cdp.send('ServiceWorker.dispatchSyncEvent', { origin: new URL(baseURL!).origin, registrationId: await registrationId, tag: 'ts-outbox', lastChance: false });
        await expect.poll(async () => {
            const res = await idle.request.get('/api/events/active/bundle');
            return ((await res.json()) as { syncedReportIds?: string[] }).syncedReportIds ?? [];
        }, { timeout: 30_000 }).toContain(id);
    });

    test('a pit report with a photo saved offline: the report goes first, the photo follows and is attached', async ({ page, context }) => {
        await readyScouter(page);
        await offline(context);
        await page.goto('/pit/team?t=2630');
        const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
        await page.locator('[data-testid="pit-form"] input[type="file"]').first().setInputFiles({ name: 'robot.png', mimeType: 'image/png', buffer: png });
        await expect(page.getByRole('img', { name: 'Robot' })).toHaveCount(1);
        await page.getByRole('button', { name: /Save/ }).first().click();
        await expect(page).toHaveURL(/\/pit$/);
        await page.goto('/uploads');
        const row = page.getByTestId('outbox-item').filter({ hasText: 'Pit · 2630' });
        await expect(row).toHaveAttribute('data-status', 'pending');
        await expect(row.getByTestId('row-photos-waiting')).toContainText('1 photo waiting');

        await online(context);
        await expect(row).toHaveAttribute('data-status', 'synced', { timeout: 30_000 });
        await expect(row.getByTestId('row-photos-waiting')).toHaveCount(0, { timeout: 30_000 });
        const res = await page.request.get(`/api/pit?event=${event.id}&team=2630`);
        expect(((await res.json()) as { report: { photos: string[] } }).report.photos).toHaveLength(1);
    });

    test('backup file: a scouter saves unsent reports to a file and a lead imports it', async ({ page, context, browser }) => {
        await readyScouter(page);
        await offline(context);
        await page.goto(slotUrl(2, 'blue1'));
        const id = await submitNoShow(page);
        await page.goto('/uploads');
        const download = page.waitForEvent('download');
        await page.getByRole('button', { name: 'More actions' }).click();
        await page.getByRole('menuitem', { name: 'Save backup file' }).click();
        const file = await (await download).path();

        const leadCtx = await browser.newContext({ serviceWorkers: 'allow' });
        const lead = await leadCtx.newPage();
        await readyScouter(lead, 'lead');
        await lead.goto('/admin/scan');
        await lead.getByTestId('import-backup').setInputFiles(file);
        await expect(lead.getByTestId('received-item')).toHaveCount(1);
        await expect(lead.getByTestId('received-item')).toHaveAttribute('data-status', 'synced', { timeout: 30_000 });
        await leadCtx.close();

        // The scouter's phone sends its own copy later; the server keeps one report.
        await online(context);
        await expect(page.locator(`[data-report="${id}"]`)).toHaveAttribute('data-status', 'synced', { timeout: 30_000 });
    });

    test('old slot links redirect to the offline-ready page', async ({ page }) => {
        await readyScouter(page);
        await page.goto(`/scout/${event.key}_qm1/red1`);
        await expect(page).toHaveURL(new RegExp(`/scout/slot\\?m=${event.key}_qm1&s=red1`));
        await expect(page.getByTestId('match-form')).toBeVisible();
        await page.goto('/pit/2630');
        await expect(page).toHaveURL(/\/pit\/team\?t=2630/);
    });
});
