import { test, expect } from '@playwright/test';
import { loginAs, qaName, trackConsoleErrors } from './helpers';
import { seedEvent } from './seed';

test.describe('match page for the drive team', () => {
    test('stacked alliance tables show every column, both predictions, phase matchup, hints and robots @phone', async ({ page, request }) => {
        const errors = trackConsoleErrors(page);
        const event = await seedEvent(request, { simulate: true, label: 'match' });
        await loginAs(page, qaName('strategy'), { role: 'strategy' });
        await page.goto(`/matches/${event.key}_qm1`);

        // Q1 has 2630 on red, so red comes first and is marked as us.
        const alliances = page.getByRole('region', { name: /alliance$/ });
        await expect(alliances).toHaveCount(2);
        await expect(alliances.first()).toHaveAttribute('aria-label', 'Red alliance');
        for (const section of await alliances.all()) {
            await expect(section.getByTestId('alliance-row')).toHaveCount(3);
            // The last column is reachable and not clipped (xP used to be cut off in half-width cards).
            // Columns with no data for any robot (EPA, xP on a manual event) are hidden, so check Issues.
            await expect(section.getByRole('columnheader', { name: 'xP', exact: true })).toHaveCount(0);
            const last = section.getByRole('columnheader', { name: 'Issues', exact: true });
            await last.scrollIntoViewIfNeeded();
            await expect(last).toBeInViewport({ ratio: 1 });
        }

        // The summary comes first and answers "will we win" (or the result once played).
        const summary = page.getByTestId('match-summary');
        await expect(summary).toBeVisible();
        await expect(summary.getByTestId('match-win-chance').or(summary.getByTestId('match-result'))).toBeVisible();
        expect(await summary.evaluate(el => el.getBoundingClientRect().top)).toBeLessThan(await alliances.first().evaluate(el => el.getBoundingClientRect().top));
        await expect(page.getByTestId('prediction-scouting')).toContainText(/Based on \d+ reports/);
        // A manual event has no Statbotics / match13 data: the second prediction explains how to get it.
        await expect(page.getByTestId('prediction-external')).toContainText('Sync the event');
        await expect(page.getByTestId('phase-matchup')).toContainText('Teleop');
        await expect(page.getByTestId('strategy-hints')).toContainText('Biggest threat');
        await expect(page.getByTestId('robot-card')).toHaveCount(6);
        await expect(page.getByTestId('robot-card').first()).toHaveAttribute('data-team', '2630');
        expect(errors).toEqual([]);
    });
});
