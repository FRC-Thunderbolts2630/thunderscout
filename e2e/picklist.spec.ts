import { test, expect, type Page } from '@playwright/test';
import { apiLogin, loginAs, qaName, trackConsoleErrors } from './helpers';
import { seedEvent } from './seed';

/*
 * The picklist tab (ThunderPick merged into ThunderScout): lists belong to the event, store only
 * decisions (order, picked / blacklisted, notes, formulas) and read their numbers live from the Teams
 * page's analytics with the same statistic (Average / Top 80% / Recent 3 / Max).
 */

const rows = (page: Page) => page.getByTestId('table-row');
const orderOf = (page: Page, team: string) => page.getByLabel(`Picklist order for team ${team}`);
/** Team numbers in screen order. */
const screenOrder = async (page: Page) => rows(page).evaluateAll(els => els.map(e => e.getAttribute('data-team')!));
const saved = (page: Page) => expect(page.getByTestId('save-status')).toHaveText('All changes saved', { timeout: 15_000 });

async function newList(page: Page, name: string) {
    await page.goto('/picklist');
    await page.getByRole('button', { name: /New picklist|^New$/ }).first().click();
    await page.getByLabel('Name').fill(name);
    await page.getByRole('button', { name: 'Create' }).click();
    await expect(page).toHaveURL(/\/picklist\/[0-9a-f-]{36}$/);
    await expect(page.getByTestId('picklist-name')).toHaveText(name);
    await expect(rows(page).first()).toBeVisible({ timeout: 30_000 });
}

test.describe('picklist', () => {
    test('API: event lists with optimistic saves; only admin, super scouter and strategy may use it', async ({ request }) => {
        await seedEvent(request, { label: 'pick-api' });
        await apiLogin(request, qaName('scouter'));
        expect((await request.get('/api/picklists')).status()).toBe(403);
        await apiLogin(request, qaName('lead'), { role: 'lead' });
        expect((await request.get('/api/picklists')).status()).toBe(403);

        await apiLogin(request, qaName('super'), { role: 'super_scouter' });
        const name = qaName('list');
        const body = { name, data: [{ teamNumber: 2630, picklistOrder: 1 }], sortOrder: 'Picklist Order', sortDirection: 'asc', computedColumns: [] };
        const created = await request.post('/api/picklists', { data: body });
        expect(created.status(), await created.text()).toBe(201);
        const { picklist } = await created.json();
        expect((await request.post('/api/picklists', { data: body })).status()).toBe(409); // same name, same event

        // Numbers are never stored: a metric value in a row is refused.
        expect((await request.put(`/api/picklists/${picklist.id}`, { data: { ...body, version: 1, data: [{ teamNumber: 2630, picklistOrder: 1, epa: 50 }] } })).status()).toBe(400);

        await apiLogin(request, qaName('strategy'), { role: 'strategy' });
        const ok = await request.put(`/api/picklists/${picklist.id}`, { data: { ...body, version: 1, data: [{ teamNumber: 2630, picklistOrder: 1, notes: 'fast' }] } });
        expect(ok.ok(), await ok.text()).toBeTruthy();
        expect((await ok.json()).picklist).toMatchObject({ version: 2, data: [{ teamNumber: 2630, notes: 'fast' }] });
        const stale = await request.put(`/api/picklists/${picklist.id}`, { data: { ...body, version: 1 } });
        expect(stale.status()).toBe(409);
        expect(await stale.json()).toMatchObject({ reason: 'version_conflict', currentVersion: 2 });
        expect((await request.put(`/api/picklists/${picklist.id}`, { data: { ...body, version: 1, force: true } })).ok()).toBeTruthy();

        const list = await (await request.get('/api/picklists')).json();
        expect(list.picklists.map((p: { name: string }) => p.name)).toContain(name);
        expect((await request.delete(`/api/picklists/${picklist.id}`)).status()).toBe(204);
        expect((await request.get(`/api/picklists/${picklist.id}`)).status()).toBe(404);
    });

    test('build a list: teams arrive best first, reorder, pick, note, formula; everything survives a reload @phone', async ({ page, request }) => {
        const errors = trackConsoleErrors(page);
        await seedEvent(request, { simulate: true, label: 'pick-ui' });
        await loginAs(page, qaName('strategy'), { role: 'strategy' });
        await newList(page, qaName('day 2'));
        await expect(page.getByTestId('picklist-cards')).toBeVisible();
        const before = await screenOrder(page);
        expect(before.length).toBeGreaterThan(5);
        await expect(orderOf(page, before[0])).toHaveValue('1');

        // Move the 4th team to the top from its row menu.
        const fourth = before[3];
        await page.getByRole('button', { name: `Actions for team ${fourth}` }).click();
        await page.getByRole('menuitem', { name: 'Move to top' }).click();
        await expect(orderOf(page, fourth)).toHaveValue('1');

        // Mark the (old) first team as picked: it leaves the list and the rest close the gap.
        await page.getByRole('button', { name: `Mark team ${before[0]} as picked` }).click();
        await expect(page.locator(`[data-testid="table-row"][data-team="${before[0]}"]`)).toHaveAttribute('data-picked', 'true');
        await expect(page.getByTestId('picked-divider')).toBeVisible();

        // A notes column and a formula column.
        await page.getByRole('button', { name: /^(Column|New column)$/ }).first().click();
        await page.getByRole('dialog').getByRole('radio', { name: /^Text/ }).check();
        await page.getByRole('dialog').getByLabel('Column name').fill('Notes');
        await page.getByRole('dialog').getByRole('button', { name: 'Add Column' }).click();
        const note = page.getByLabel(`Notes for team ${fourth}`);
        await note.fill('great driver');
        await note.press('Enter');

        await page.getByRole('button', { name: /^(Column|New column)$/ }).first().click();
        await page.getByRole('dialog').getByLabel('Column name').fill('Score');
        await page.getByRole('dialog').locator('#formula').fill('2 * EPA + Matches');
        await page.getByRole('dialog').getByRole('button', { name: 'Add Column' }).click();
        await expect(page.getByRole('columnheader', { name: /Score/ })).toBeVisible();

        await saved(page);
        await page.reload();
        await expect(orderOf(page, fourth)).toHaveValue('1');
        await expect(page.locator(`[data-testid="table-row"][data-team="${before[0]}"]`)).toHaveAttribute('data-picked', 'true');
        await expect(page.getByLabel(`Notes for team ${fourth}`)).toHaveValue('great driver');
        await expect(page.getByRole('columnheader', { name: /Score/ })).toBeVisible();
        expect(errors).toEqual([]);
    });

    test('Average to Max changes the numbers, never the order; the choice is shared with Teams', async ({ page, request }) => {
        await seedEvent(request, { simulate: true, label: 'pick-mode' });
        await loginAs(page, qaName('strategy'), { role: 'strategy' });
        await newList(page, qaName('modes'));
        const statMode = page.getByTestId('stat-mode').first();
        await statMode.getByRole('tab', { name: 'Average' }).click();
        await saved(page);
        const order = await screenOrder(page);
        const cells = page.getByTestId('cell');
        const avgValues = await cells.allTextContents();
        await statMode.getByRole('tab', { name: 'Max' }).click();
        await expect.poll(async () => (await cells.allTextContents()).join('|')).not.toBe(avgValues.join('|'));
        expect(await screenOrder(page)).toEqual(order);
        await page.goto('/teams');
        await expect(page.getByTestId('stat-mode').first().getByRole('tab', { selected: true })).toHaveText('Max');
    });

    test('two people edit the same list at once: both edits survive', async ({ page, request, browser }) => {
        await seedEvent(request, { simulate: true, label: 'pick-merge' });
        await loginAs(page, qaName('strategy'), { role: 'strategy' });
        await newList(page, qaName('shared'));
        await saved(page);
        const url = page.url();
        const order = await screenOrder(page);

        const otherCtx = await browser.newContext();
        const other = await otherCtx.newPage();
        await loginAs(other, qaName('admin'), { role: 'admin' });
        await other.goto(url);
        await expect(rows(other).first()).toBeVisible({ timeout: 30_000 });

        // At the same time: A moves the last team to the top, B marks the second team as picked.
        const last = order[order.length - 1];
        await page.getByRole('button', { name: `Actions for team ${last}` }).click();
        await page.getByRole('menuitem', { name: 'Move to top' }).click();
        await other.getByRole('button', { name: `Mark team ${order[1]} as picked` }).click();
        await saved(page);
        await saved(other);

        for (const p of [page, other]) {
            await p.reload();
            await expect(orderOf(p, last)).toHaveValue('1');
            await expect(p.locator(`[data-testid="table-row"][data-team="${order[1]}"]`)).toHaveAttribute('data-picked', 'true');
        }
        await otherCtx.close();
    });

    test('roles: super scouter has the Picklist tab; scouters and leads do not', async ({ page, request }) => {
        await seedEvent(request, { label: 'pick-roles' });
        await loginAs(page, qaName('super'), { role: 'super_scouter' });
        await page.goto('/picklist');
        await expect(page.getByTestId('role-blocked')).toHaveCount(0);
        await expect(page.getByRole('heading', { name: 'Picklists' })).toBeVisible();

        for (const role of ['scouter', 'lead'] as const) {
            await page.request.post('/api/auth/logout');
            await loginAs(page, qaName(role), { role });
            await page.goto('/picklist');
            await expect(page.getByTestId('role-blocked'), role).toBeVisible();
        }
    });
});
