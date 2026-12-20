import { test, expect } from '@playwright/test';
import { apiLogin, loginAs, qaName, trackConsoleErrors } from './helpers';
import { seedEvent } from './seed';

test.describe('team statistics modes', () => {
    test('Average · Top 80% · Recent 3 · Max change the numbers, explain themselves, and stick across pages @phone', async ({ page, request }) => {
        const errors = trackConsoleErrors(page);
        await seedEvent(request, { simulate: true, label: 'modes' });
        await loginAs(page, qaName('strategy'), { role: 'strategy' });
        await page.goto('/teams');
        const control = page.getByTestId('stat-mode').first();
        await expect(control.getByRole('tab', { selected: true })).toHaveText(/Average|Avg/);
        // Each option explains its calculation (hover title + info popover for touch).
        await expect(control.getByRole('tab', { name: /Top 80%/ })).toHaveAttribute('title', /worst 20%/);
        await control.getByRole('button', { name: 'How each statistic is calculated' }).click();
        await expect(page.getByTestId('stat-mode-help')).toContainText('Average of the last 3 matches');
        await page.keyboard.press('Escape');

        const firstRow = page.locator('tbody tr').first();
        const avgText = await firstRow.innerText();
        await control.getByRole('tab', { name: 'Max' }).click();
        await expect(firstRow).not.toHaveText(avgText);

        // The choice follows to the team page and Compare.
        await page.goto('/teams/2630');
        await expect(page.getByTestId('stat-mode').first().getByRole('tab', { selected: true })).toHaveText('Max');
        await expect(page.getByText(/Max · \d+ match/).first()).toBeVisible();
        await page.goto('/compare?teams=2630,1690');
        await expect(page.getByTestId('stat-mode').first().getByRole('tab', { selected: true })).toHaveText('Max');
        expect(errors).toEqual([]);
    });
});
