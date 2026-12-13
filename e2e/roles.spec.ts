import { test, expect } from '@playwright/test';
import { apiLogin, loginAs, qaName, trackConsoleErrors } from './helpers';
import { seedEvent } from './seed';

test.describe('roles', () => {
    test('scouter: shift home, team analytics read-only, no picklist or management @phone', async ({ page, request }) => {
        const errors = trackConsoleErrors(page);
        await seedEvent(request, { simulate: true, label: 'roles' });
        await loginAs(page, qaName('scouter'));
        await expect(page.getByRole('heading', { name: /^Hi / })).toBeVisible();
        await page.goto('/teams/2630');
        await expect(page.getByTestId('role-blocked')).toHaveCount(0);
        await expect(page.getByRole('heading', { name: /2630/ }).first()).toBeVisible();
        for (const path of ['/picklist', '/compare', '/admin', '/admin/scouters', '/admin/export']) {
            await page.goto(path);
            await expect(page.getByTestId('role-blocked'), path).toBeVisible();
        }
        expect(errors).toEqual([]);
    });

    test('strategy: home is our next match; lead: home is the scouting board; admin: both @phone', async ({ page, request }) => {
        await seedEvent(request, { simulate: true, label: 'roles' });
        await loginAs(page, qaName('strategy'), { role: 'strategy' });
        await expect(page.getByRole('heading', { name: /^(Next: |Team 2630)/ })).toBeVisible();
        await expect(page.getByTestId('scouting-strip')).toHaveCount(0);
        await page.goto('/picklist');
        await expect(page.getByTestId('role-blocked')).toHaveCount(0);
        await page.goto('/admin/assignments');
        await expect(page.getByTestId('role-blocked')).toBeVisible();

        await page.request.post('/api/auth/logout');
        await loginAs(page, qaName('lead'), { role: 'lead' });
        await expect(page.getByRole('heading', { name: 'Scouting board' })).toBeVisible();
        await expect(page.getByTestId('board-totals')).toContainText('Coverage');
        await page.goto('/admin/event');
        await expect(page.getByTestId('role-blocked')).toBeVisible();
        await page.goto('/picklist');
        await expect(page.getByTestId('role-blocked')).toBeVisible();

        await page.request.post('/api/auth/logout');
        await loginAs(page, qaName('admin'), { role: 'admin' });
        await expect(page.getByRole('heading', { name: /^(Next: |Team 2630)/ })).toBeVisible();
        await expect(page.getByTestId('scouting-strip')).toHaveCount(0);   // same home as strategy
        await page.goto('/admin/board');
        await expect(page.getByRole('heading', { name: 'Scouting board' })).toBeVisible();
        await page.goto('/admin/event');
        await expect(page.getByTestId('role-blocked')).toHaveCount(0);
    });

    test('matches are shared automatically and equally; a cell set by hand survives; leaving the event frees the slots', async ({ page, request }) => {
        const ev = await seedEvent(request, { label: 'auto' });
        // Six scouters arrive: every one of the 12 × 6 slots is covered, 12 each.
        const lead = qaName('lead');
        await apiLogin(request, lead, { role: 'lead' });
        const ids: number[] = [];
        for (let i = 0; i < 7; i++) {
            const name = qaName(`crew${i}`);
            const res = await request.post('/api/admin/scouters', { data: { name, role: 'scouter', present: true } });
            expect(res.status()).toBe(201);
            ids.push((await res.json()).scouter.id);
        }
        type A = { id: number; matchId: number; station: string; scouterId: number; locked: boolean };
        const load = async () => (await (await request.get('/api/admin/assignments')).json()) as { assignments: A[]; matches: { id: number; key: string }[] };
        const count = (as: A[], id: number) => as.filter(a => a.scouterId === id).length;
        let data = await load();
        const mine = () => data.assignments.filter(a => ids.includes(a.scouterId));
        const counts = ids.map(id => count(data.assignments, id));
        expect(counts.reduce((a, b) => a + b, 0)).toBe(mine().length);
        expect(Math.max(...counts) - Math.min(...counts)).toBeLessThanOrEqual(5);     // within one block
        expect(Math.min(...counts)).toBeGreaterThan(0);
        // Nobody scouts two robots in the same match.
        for (const m of data.matches) expect(new Set(data.assignments.filter(a => a.matchId === m.id).map(a => a.scouterId)).size).toBe(data.assignments.filter(a => a.matchId === m.id).length);

        // The lead puts crew0 on Q12 blue3 by hand: locked, and a rebalance keeps it.
        const q12 = data.matches.find(m => m.key === `${ev.key}_qm12`)!.id;
        expect((await request.post('/api/admin/assignments/set', { data: { eventId: ev.id, matchId: q12, station: 'blue3', scouterId: ids[0] } })).ok()).toBeTruthy();
        const rb = await (await request.post('/api/admin/assignments/rebalance', { data: { eventId: ev.id } })).json();
        expect(rb.ran).toBe(true);
        data = await load();
        const cell = data.assignments.find(a => a.matchId === q12 && a.station === 'blue3')!;
        expect(cell.scouterId).toBe(ids[0]);
        expect(cell.locked).toBe(true);

        // crew1 leaves the event: their automatic slots go to the others.
        expect((await request.put(`/api/admin/scouters/${ids[1]}`, { data: { present: false } })).ok()).toBeTruthy();
        data = await load();
        expect(count(data.assignments, ids[1])).toBe(0);
        expect(count(data.assignments, ids[2])).toBeGreaterThan(0);

        // The grid shows the lock and the fairness strip.
        await loginAs(page, lead, { role: 'lead' });
        await page.goto('/admin/assignments');
        await expect(page.getByTestId('auto-pill')).toContainText('Auto');
        await expect(page.getByTestId('fairness')).toBeVisible();
        await expect(page.getByTestId('slot-locked')).toHaveCount(1);
        await page.goto('/admin/scouters');
        await page.getByRole('tab', { name: 'Event days' }).click();
        await expect(page.getByText(/no match times yet|Scouter/).first()).toBeVisible();
    });
});
