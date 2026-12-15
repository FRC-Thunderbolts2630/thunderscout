import { test, expect } from '@playwright/test';
import { apiLogin, loginAs, qaName, trackConsoleErrors } from './helpers';
import { seedEvent } from './seed';

test.describe('scouter shift and game', () => {
    test('home shows my next match, the break between assignments, and XP after a report', async ({ page, request }) => {
        const errors = trackConsoleErrors(page);
        const ev = await seedEvent(request, { label: 'game' });
        const name = qaName('gamer');
        await loginAs(page, name);
        const me = await (await page.request.get('/api/auth/me')).json();

        // Admin assigns this scouter Q2 (red1) and Q6 (blue2): Q3–Q5 are a break.
        await apiLogin(request, qaName('lead'), { admin: true });
        const { matches } = await (await request.get('/api/admin/assignments')).json();
        const id = (n: number) => matches.find((m: { key: string }) => m.key === `${ev.key}_qm${n}`).id;
        for (const [n, station] of [[2, 'red1'], [6, 'blue2']] as const) {
            const r = await request.post('/api/admin/assignments/set', { data: { eventId: ev.id, matchId: id(n), station, scouterId: me.session.scouterId } });
            expect(r.ok()).toBeTruthy();
        }

        await page.goto('/');
        // No results yet, so the field is on Q1 and my Q2 is one match away.
        await expect(page.getByTestId('shift-card')).toHaveAttribute('data-status', 'soon');
        await expect(page.getByTestId('shift-card')).toContainText('Get ready');
        await expect(page.getByTestId('shift-break')).toHaveCount(1);
        await expect(page.getByTestId('shift-break')).toContainText('3 matches');
        await expect(page.getByTestId('progress-card')).toContainText('Rookie');

        // Scout the assigned match, quickly.
        await page.getByTestId('shift-card').click();
        await page.getByRole('button', { name: 'Start without timer' }).click();
        await page.getByRole('button', { name: 'Next: Teleop' }).click();
        await page.getByRole('button', { name: 'Next: End' }).click();
        await page.getByRole('radio', { name: "Didn't climb" }).click();
        await page.getByRole('button', { name: 'Next: Post' }).click();
        await page.getByRole('radio', { name: 'None' }).click();
        await page.getByRole('radio', { name: 'No freeze' }).click();
        await page.getByRole('button', { name: 'Next: Review' }).click();
        await page.getByRole('button', { name: 'Submit report' }).click();
        await expect(page.getByTestId('xp-gain')).toHaveText(/\+5 XP/);
        await expect(page.getByTestId('sync-status')).toHaveText(/Synced/, { timeout: 15_000 });

        // Leaderboard counts it: 5 for the report (accuracy XP comes later, once matches are checked).
        await page.goto('/leaderboard');
        const row = page.locator(`[data-testid="leaderboard-row"][data-scouter="${name}"]`);
        await expect(row.getByRole('cell').nth(2)).toHaveText('5');
        await expect(row).toContainText('you');
        expect(errors).toEqual([]);
    });
});
