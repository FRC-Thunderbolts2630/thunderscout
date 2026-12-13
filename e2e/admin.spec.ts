import { test, expect } from '@playwright/test';
import { loginAs, qaName, trackConsoleErrors } from './helpers';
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

    test('scouters page toggles presence and locks the roster', async ({ page, request }) => {
        await seedEvent(request);
        const lead = qaName('lead');
        await loginAs(page, lead, { admin: true });
        await page.goto('/admin/scouters');
        const row = page.locator(`[data-testid="scouter-row"][data-scouter="${lead}"]`);
        await expect(row).toBeVisible();
        await row.getByRole('switch', { name: `${lead} present` }).click();
        await expect(row.getByRole('switch', { name: `${lead} present` })).toHaveAttribute('aria-checked', 'false');
        await page.getByRole('switch', { name: 'Lock the roster' }).click();
        await expect(page.getByRole('switch', { name: 'Lock the roster' })).toHaveAttribute('aria-checked', 'true');
        // Locked roster: a brand-new name cannot sign in
        const res = await request.post('/api/auth/session', { data: { passcode: process.env.TEAM_PASSCODE ?? '2630', scouterName: qaName('stranger'), deviceId: crypto.randomUUID() } });
        expect(res.status()).toBe(403);
        await page.getByRole('switch', { name: 'Lock the roster' }).click();
    });
});
