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

    test('users page: add a user, change the role, toggle presence, reset the PIN', async ({ page, request }) => {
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
        await row.getByRole('switch', { name: `${name} present` }).click();
        await expect(row.getByRole('switch', { name: `${name} present` })).toHaveAttribute('aria-checked', 'false');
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
});
