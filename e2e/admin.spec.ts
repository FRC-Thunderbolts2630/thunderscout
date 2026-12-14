import { test, expect } from '@playwright/test';
import { apiLogin, loginAs, qaName, trackConsoleErrors, usernameOf } from './helpers';
import { seedEvent } from './seed';

test.describe('admin', () => {
    test('event page lists the seeded event, matches page shows the schedule', async ({ page, request }) => {
        const errors = trackConsoleErrors(page);
        const ev = await seedEvent(request, { simulate: true });
        await loginAs(page, qaName('lead'), { admin: true });
        await page.goto('/admin/event');
        const card = page.locator(`[data-testid="event-card"][data-event-key="${ev.key}"]`);
        await expect(card).toBeVisible();
        await expect(card.getByText('Active')).toBeVisible();
        await expect(card.getByText(/12 matches/)).toBeVisible();
        await page.goto('/matches');
        await page.getByRole('tab', { name: /^All/ }).click();
        await expect(page.getByTestId('match-row')).toHaveCount(12);
        await expect(page.locator('[data-testid="match-row"][data-match$="_qm1"]')).toContainText('2630');
        expect(errors).toEqual([]);
    });

    test('users page: add a user, change the role, reset the PIN', async ({ page, request }) => {
        await seedEvent(request);
        await loginAs(page, qaName('lead'), { role: 'lead' });
        await page.goto('/admin/scouters');
        const name = qaName('rookie');
        await page.getByRole('button', { name: /^Add/ }).click();
        await page.getByLabel('Name', { exact: true }).fill(name);
        await expect(page.getByLabel('Username')).toHaveValue(usernameOf(name));
        // A lead cannot hand out the admin role.
        await expect(page.getByLabel('Role', { exact: true }).locator('option')).toHaveText(['Scouter', 'Super scouter', 'Lead scouter', 'Drive team / strategy']);
        await page.getByRole('button', { name: 'Add', exact: true }).click();
        const row = page.locator(`[data-testid="scouter-row"][data-scouter="${name}"]`);
        await expect(row).toBeVisible();
        await expect(row).toContainText('PIN not set');
        await row.getByLabel(`Role of ${name}`).selectOption('super_scouter');
        // Users is accounts only: who scouts which day lives on the Assignments page.
        await expect(row.getByRole('switch')).toHaveCount(0);
        await expect(page.getByRole('tab', { name: 'Event days' })).toHaveCount(0);
        // The new user picks a PIN; after a reset the PIN is gone again.
        await apiLogin(request, name);
        await page.reload();
        await expect(row).toBeVisible();
        await expect(row).not.toContainText('PIN not set');
        await expect(row.getByLabel(`Role of ${name}`)).toHaveValue('super_scouter');
        await row.getByRole('button', { name: `Reset PIN of ${name}` }).click();
        await page.getByRole('button', { name: 'Reset PIN', exact: true }).click();
        await expect(row).toContainText('PIN not set');
    });

    test('users page: add many from a pasted list, then share the sign-in sheet; Manage has no Export', async ({ page, request }) => {
        await seedEvent(request);
        const lead = qaName('lead');
        await loginAs(page, lead, { role: 'lead' });
        await page.goto('/admin/scouters');
        const a = qaName('alpha'), b = qaName('bravo');
        await page.getByRole('button', { name: 'More actions' }).click();
        await page.getByRole('menuitem', { name: 'Add many…' }).click();
        // the lead already has an account: shown as skipped, not created twice
        await page.getByLabel('Names').fill(`${a}\n\n${b}\n${lead}`);
        const preview = page.getByTestId('many-preview');
        await expect(preview.locator('tbody tr')).toHaveCount(2);
        await expect(preview).toContainText(usernameOf(a));
        await expect(page.getByTestId('many-skipped')).toContainText(lead);
        await page.getByRole('button', { name: 'Add 2 users' }).click();
        for (const n of [a, b]) await expect(page.locator(`[data-testid="scouter-row"][data-scouter="${n}"]`)).toContainText('PIN not set');

        // A lead cannot bulk-create an admin.
        const res = await (await page.request.post('/api/admin/scouters/bulk', { data: { users: [{ name: qaName('boss2'), username: usernameOf(qaName('boss2')), role: 'admin' }] } })).json();
        expect(res.results[0].status).toBe('forbidden');

        await page.getByRole('button', { name: 'More actions' }).click();
        await page.getByRole('menuitem', { name: 'Sign-in sheet' }).click();
        const sheet = page.getByTestId('sign-in-sheet');
        await expect(sheet).toContainText(usernameOf(a));
        await expect(sheet).toContainText(usernameOf(b));
        await page.keyboard.press('Escape');

        await page.goto('/admin');
        await expect(page.getByRole('link', { name: /^Export/ })).toHaveCount(0);
        await expect(page.getByRole('link', { name: /^Assignments/ })).toBeVisible();
    });
});

