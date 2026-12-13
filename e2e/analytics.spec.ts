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

    test('export accepts every mode; Max ≥ Average for scoring columns; old mode names fall back to Average', async ({ request }) => {
        await seedEvent(request, { simulate: true, label: 'modes-export' });
        await apiLogin(request, qaName('strategy'), { role: 'strategy' });
        type Preview = { headers: string[]; rows: (number | string)[][] };
        const get = async (mode: string) => (await (await request.get(`/api/export/preview?mode=${mode}`)).json()) as Preview;
        const [avg, top, recent, max, old] = await Promise.all(['mean', 'top80', 'recent3', 'max', 'capability'].map(get));
        for (const p of [avg, top, recent, max]) expect(p.headers).toHaveLength(27);
        expect(old.rows).toEqual(avg.rows);
        const col = avg.headers.indexOf('Auto Fuel Only');
        expect(col).toBeGreaterThanOrEqual(0);
        for (let i = 0; i < avg.rows.length; i++) {
            const a = avg.rows[i][col], m = max.rows[i][col];
            if (typeof a === 'number' && typeof m === 'number') expect(m).toBeGreaterThanOrEqual(a);
        }
        expect(max.rows).not.toEqual(avg.rows);
    });
});
