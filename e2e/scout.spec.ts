import { test, expect } from '@playwright/test';
import { loginAs, qaName, trackConsoleErrors } from './helpers';
import { seedEvent } from './seed';

test.describe('match scouting', () => {
    test.beforeEach(async ({ request }) => { await seedEvent(request); });

    test('pick a match, count, submit, and the report reaches the server with derived points', async ({ page, request }) => {
        const errors = trackConsoleErrors(page);
        const name = qaName('scouter');
        await loginAs(page, name);
        await page.goto('/scout');
        await page.getByRole('link', { name: 'Scout Q1 Red 1 team 2630' }).click();
        await expect(page.getByTestId('match-form')).toHaveAttribute('data-stage', 'pregame');
        await expect(page.getByText('2630', { exact: true }).first()).toBeVisible();

        await page.getByRole('button', { name: 'Match started' }).click();
        await expect(page.getByTestId('match-form')).toHaveAttribute('data-stage', 'auto');
        await page.getByRole('button', { name: 'Add 5 to Auto fuel scored' }).click();
        await page.getByRole('button', { name: 'Add 1 to Auto fuel scored' }).click();
        await page.getByRole('button', { name: 'Add 1 to Auto fuel scored' }).click();
        await page.getByRole('button', { name: 'Remove 1 from Auto fuel scored' }).click();
        await expect(page.getByTestId('counter-total').filter({ has: page.locator('[data-field="autoFuel"]') }).or(page.locator('[data-testid="counter-total"][data-field="autoFuel"]'))).toHaveText('6');
        await page.getByRole('radio', { name: 'L1 middle' }).click();
        // undo the last action (the climb choice)
        await page.getByRole('button', { name: /^Undo auto climb/ }).click();
        await expect(page.getByRole('radio', { name: 'L1 middle' })).toHaveAttribute('aria-checked', 'false');
        await page.getByRole('radio', { name: 'L1 side' }).click();

        await page.getByRole('button', { name: 'Next: Teleop' }).click();
        await page.getByRole('button', { name: 'Add 10 to Fuel scored' }).click();
        await page.getByRole('button', { name: 'Add 10 to Fuel scored' }).click();
        await page.getByRole('button', { name: 'Add 5 to Fuel scored' }).click();
        await page.getByRole('button', { name: 'Add 5 to Delivery fuel (passed to the other side)' }).click();
        await expect(page.getByRole('checkbox', { name: 'Delivered while hub active' })).toBeVisible();
        await page.getByRole('checkbox', { name: 'Delivered while hub active' }).click();

        await page.getByRole('button', { name: 'Next: End' }).click();
        await page.getByRole('radio', { name: 'L2 side' }).click();
        await page.getByRole('button', { name: 'Next: Post' }).click();
        await page.getByRole('radio', { name: 'During inactive hub' }).click();
        await expect(page.getByRole('radiogroup', { name: 'Defense rating' })).toBeVisible();
        await page.getByRole('radio', { name: 'Defense rating 4' }).click();
        await page.getByRole('radio', { name: 'Delivery rating 3' }).click();
        await page.getByRole('radio', { name: 'No freeze' }).click();
        await page.getByRole('button', { name: 'Fast cycles' }).click();

        await page.getByRole('button', { name: 'Next: Review' }).click();
        await expect(page.getByText('Everything is filled in')).toBeVisible();
        await page.getByRole('button', { name: 'Submit report' }).click();
        await expect(page).toHaveURL(/\/scout\/submitted\?report=/);
        await expect(page.getByTestId('sync-status')).toHaveText(/Synced/, { timeout: 15_000 });

        // Server has it with the right derived numbers: 6 auto fuel + 15 (L1 climb) + 25 teleop + 20 (L2) = 66
        const me = await request.get('/api/auth/me');
        if (me.status() === 401) {
            // request context is separate from the page; sign in as the same scouter
            const { apiLogin } = await import('./helpers');
            await apiLogin(request, name);
        }
        const ev = await (await request.get('/api/events/active')).json();
        const res = await request.get(`/api/reports?event=${ev.event.id}&team=2630`);
        const { reports } = await res.json();
        expect(reports).toHaveLength(1);
        expect(reports[0].derived.autoFuelOnly).toBe(6);
        expect(reports[0].derived.autoPoints).toBe(21);
        expect(reports[0].derived.teleopPoints).toBe(25);
        expect(reports[0].derived.endgamePoints).toBe(20);
        expect(reports[0].derived.contributedPoints).toBe(66);
        expect(reports[0].derived.deliveredFuel).toBe(5);
        expect(reports[0].data.notes).toBe('Fast cycles');
        expect(reports[0].scouterName).toBe(name);
        expect(reports[0].status).toBe('submitted');
        expect(errors).toEqual([]);
    });

    test('no-show short-circuits the form', async ({ page }) => {
        await loginAs(page, qaName('scouter'));
        await page.goto('/scout/' + (await activeKey(page)) + '_qm2/blue1');
        await page.getByRole('button', { name: 'Robot did not show' }).click();
        await page.getByRole('button', { name: 'No-show' }).click();
        await expect(page.getByTestId('match-form')).toHaveAttribute('data-stage', 'review');
        await expect(page.getByText('Marked as a no-show')).toBeVisible();
        await page.getByRole('button', { name: 'Submit report' }).click();
        await expect(page).toHaveURL(/\/scout\/submitted/);
    });

    test('offline: the report waits in the outbox and syncs when back online @phone', async ({ page, context }) => {
        // In dev the service worker is off, so open the form online, then drop the connection.
        await loginAs(page, qaName('offline'));
        await page.goto('/scout/' + (await activeKey(page)) + '_qm3/red2');
        await expect(page.getByTestId('match-form')).toHaveAttribute('data-stage', 'pregame');
        await context.setOffline(true);
        await page.getByRole('button', { name: 'Start without timer' }).click();
        await page.getByRole('button', { name: 'Add 10 to Auto fuel scored' }).click();
        await page.getByRole('button', { name: 'Next: Teleop' }).click();
        await page.getByRole('button', { name: 'Next: End' }).click();
        await page.getByRole('radio', { name: "Didn't climb" }).click();
        await page.getByRole('button', { name: 'Next: Post' }).click();
        await page.getByRole('radio', { name: 'None' }).click();
        await page.getByRole('radio', { name: 'No freeze' }).click();
        await page.getByRole('button', { name: 'Next: Review' }).click();
        await page.getByRole('button', { name: 'Submit report' }).click();
        await expect(page.getByTestId('sync-status')).toHaveText(/will send when online/i);
        await context.setOffline(false);
        await expect(page.getByTestId('sync-status')).toHaveText(/Synced/, { timeout: 20_000 });
        await page.goto('/uploads');
        await expect(page.getByTestId('outbox-item')).toHaveAttribute('data-status', 'synced');
    });
});

/** The active event's key, read from the bundle in the page's session. */
async function activeKey(page: import('@playwright/test').Page): Promise<string> {
    const res = await page.request.get('/api/events/active');
    const { event } = await res.json();
    return event.key as string;
}
