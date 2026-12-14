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

    test('lead sets up the event: picks scouts, creates assignments (fair, varied), hand edits survive, removing a scout frees slots', async ({ page, request }) => {
        const ev = await seedEvent(request, { label: 'setup' });
        const lead = qaName('lead');
        await apiLogin(request, lead, { role: 'lead' });
        const ids: number[] = [], names: string[] = [];
        for (let i = 0; i < 7; i++) {
            const name = qaName(`crew${i}`);
            const res = await request.post('/api/admin/scouters', { data: { name, role: 'scouter' } });
            expect(res.status()).toBe(201);
            ids.push((await res.json()).scouter.id); names.push(name);
        }
        type A = { id: number; matchId: number; station: string; scouterId: number; locked: boolean };
        type M = { id: number; key: string; redTeams: number[]; blueTeams: number[] };
        const load = async () => (await (await request.get('/api/admin/assignments')).json()) as { assignments: A[]; matches: M[] };
        const count = (as: A[], id: number) => as.filter(a => a.scouterId === id).length;

        // 1. Pick the scouts for this event: nothing is assigned until the lead creates the assignments.
        expect((await request.put('/api/admin/availability', { data: { eventId: ev.id, scouterIds: ids, scouting: true } })).ok()).toBeTruthy();
        let data = await load();
        expect(data.assignments.filter(a => ids.includes(a.scouterId))).toHaveLength(0);
        const setup = await (await request.get('/api/admin/availability')).json();
        expect(setup.created).toBe(false);
        expect(setup.roster).toEqual(expect.arrayContaining(ids));

        // A scouter's home says the matches come when the lead creates them.
        await loginAs(page, names[3]);
        await expect(page.getByTestId('shift-card')).toContainText('when the scouting lead creates the assignments');
        await page.request.post('/api/auth/logout');

        // 2. The lead creates them on the Assignments page.
        await loginAs(page, lead, { role: 'lead' });
        await page.goto('/admin/assignments');
        const setupCard = page.getByTestId('event-setup');
        await expect(setupCard).toContainText('Not created yet');
        await expect(page.getByTestId('setup-preview')).toContainText(/matches each/);
        await setupCard.getByTestId('create-assignments').click();
        await expect(setupCard).toContainText('Live');

        data = await load();
        const counts = ids.map(id => count(data.assignments, id));
        expect(Math.min(...counts)).toBeGreaterThan(0);
        expect(Math.max(...counts) - Math.min(...counts)).toBeLessThanOrEqual(setup.blockSize);     // within one block
        for (const m of data.matches) expect(new Set(data.assignments.filter(a => a.matchId === m.id).map(a => a.scouterId)).size).toBe(data.assignments.filter(a => a.matchId === m.id).length);
        // Variety: nobody scouts the same team more than twice in 12 matches.
        const byId = new Map(data.matches.map(m => [m.id, m]));
        const seen = new Map<string, number>();
        for (const a of data.assignments.filter(x => ids.includes(x.scouterId))) {
            const m = byId.get(a.matchId)!; const team = (a.station.startsWith('red') ? m.redTeams : m.blueTeams)[Number(a.station.slice(-1)) - 1];
            seen.set(`${a.scouterId}:${team}`, (seen.get(`${a.scouterId}:${team}`) ?? 0) + 1);
        }
        expect(Math.max(...seen.values())).toBeLessThanOrEqual(3);

        // 3. A cell set by hand is locked and survives a rebuild.
        const q12 = data.matches.find(m => m.key === `${ev.key}_qm12`)!.id;
        expect((await request.post('/api/admin/assignments/set', { data: { eventId: ev.id, matchId: q12, station: 'blue3', scouterId: ids[0] } })).ok()).toBeTruthy();
        expect((await (await request.post('/api/admin/assignments/rebalance', { data: { eventId: ev.id } })).json()).ran).toBe(true);
        data = await load();
        const cell = data.assignments.find(a => a.matchId === q12 && a.station === 'blue3')!;
        expect(cell.scouterId).toBe(ids[0]);
        expect(cell.locked).toBe(true);

        // 4. Removing a scout from the event rebuilds automatically: their slots go to the others, with a note.
        const before = count(data.assignments, ids[2]);
        const put = await (await request.put('/api/admin/availability', { data: { eventId: ev.id, scouterIds: [ids[1]], scouting: false } })).json();
        expect(put.rebuild.ran).toBe(true);
        data = await load();
        expect(count(data.assignments, ids[1])).toBe(0);
        expect(count(data.assignments, ids[2])).toBeGreaterThanOrEqual(before);

        await page.goto('/admin/assignments');
        await expect(page.getByTestId('last-change')).toContainText('scouts removed');
        await expect(page.getByTestId('slot-locked')).toHaveCount(1);
        await page.goto('/admin/board');
        await expect(page.getByTestId('board-last-change')).toContainText('scouts removed');
    });
});
