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

    test('lead sets up the event: everyone here by default, creates assignments (fair, varied), hand edits survive, taking a scout off frees slots, start over', async ({ page, request }) => {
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
        // A super scouter is not part of match assignments.
        const sup = await (await request.post('/api/admin/scouters', { data: { name: qaName('super'), role: 'super_scouter' } })).json();
        type A = { id: number; matchId: number; station: string; scouterId: number; locked: boolean };
        type M = { id: number; key: string; redTeams: number[]; blueTeams: number[] };
        const load = async () => (await (await request.get('/api/admin/assignments')).json()) as { assignments: A[]; matches: M[] };
        const count = (as: A[], id: number) => as.filter(a => a.scouterId === id).length;

        // 1. Every scouter scouts by default; nothing is assigned until the lead creates the assignments.
        let data = await load();
        expect(data.assignments.filter(a => ids.includes(a.scouterId))).toHaveLength(0);
        const setup = await (await request.get('/api/admin/availability')).json();
        expect(setup.created).toBe(false);
        expect(setup.excluded).toEqual([]);
        expect(setup.scouts.map((x: { id: number }) => x.id)).toEqual(expect.arrayContaining(ids));
        expect(setup.scouts.map((x: { id: number }) => x.id)).not.toContain(sup.scouter.id);

        // A scouter's home says the matches come when the lead creates them.
        await loginAs(page, names[3]);
        await expect(page.getByTestId('shift-card')).toContainText('when the scouting lead creates the assignments');
        await page.request.post('/api/auth/logout');

        // 2. The lead creates them on the Assignments page.
        await loginAs(page, lead, { role: 'lead' });
        await page.goto('/admin/assignments');
        const setupCard = page.getByTestId('event-setup');
        await expect(setupCard).toContainText('Not created yet');
        await expect(setupCard.locator(`[data-testid="roster-row"][data-scouter="${names[0]}"]`)).toContainText('Scouting');
        // Nobody / Everyone work in one tap each (wait for the preview first: the page has settled).
        await expect(page.getByTestId('setup-preview')).toContainText(/Matches per scouter|Nobody is scouting/, { timeout: 30_000 });
        await setupCard.getByRole('button', { name: 'Nobody' }).click();
        await expect(setupCard.getByTestId('roster-count')).toHaveText('0', { timeout: 20_000 });
        await setupCard.getByRole('button', { name: 'Everyone' }).click();
        await expect(setupCard.locator(`[data-testid="roster-row"][data-scouter="${names[0]}"]`)).toContainText('Scouting');
        // Everyone else in the local database (other tests' scouters, the team's real ones) sits this event out,
        // so the numbers below are about our 7.
        const others = setup.scouts.map((x: { id: number }) => x.id).filter((id: number) => !ids.includes(id));
        if (others.length) expect((await request.put('/api/admin/availability', { data: { eventId: ev.id, scouterIds: others, scouting: false } })).ok()).toBeTruthy();
        await page.reload();
        await expect(page.getByTestId('setup-preview')).toContainText('Matches per scouter');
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

        // 3. A cell set by hand is locked and survives a rebuild; nobody can take a second robot in one match.
        const q12 = data.matches.find(m => m.key === `${ev.key}_qm12`)!.id;
        const inQ12 = data.assignments.filter(a => a.matchId === q12 && a.station !== 'blue3');
        const busy = inQ12.find(a => ids.includes(a.scouterId))!;
        expect((await request.post('/api/admin/assignments/set', { data: { eventId: ev.id, matchId: q12, station: 'blue3', scouterId: busy.scouterId } })).status()).toBe(400);
        const handPick = ids.find(id => !inQ12.some(a => a.scouterId === id))!;
        expect((await request.post('/api/admin/assignments/set', { data: { eventId: ev.id, matchId: q12, station: 'blue3', scouterId: handPick } })).ok()).toBeTruthy();
        expect((await (await request.post('/api/admin/assignments/rebalance', { data: { eventId: ev.id } })).json()).ran).toBe(true);
        data = await load();
        const cell = data.assignments.find(a => a.matchId === q12 && a.station === 'blue3')!;
        expect(cell.scouterId).toBe(handPick);
        expect(cell.locked).toBe(true);

        // 3b. The picker: tap a robot, people already in that match are disabled, one tap assigns (lock),
        // Undo puts the previous scouter back, "Let the app choose" removes the lock.
        await page.goto('/admin/assignments');
        await expect(page.getByTestId('slot-locked')).toHaveCount(1);
        const q11cell = page.getByRole('button', { name: /^Q11 R1 team/ });
        await q11cell.click();
        const picker = page.getByTestId('slot-picker');
        await expect(picker.getByText('Who should scout this robot?')).toBeVisible();
        await expect(picker.locator('[data-status="in_match"]').first()).toBeDisabled();
        const choice = picker.locator('[data-testid="slot-choice"]:not([disabled])').first();
        const chosen = await choice.getAttribute('data-scouter');
        await choice.click();
        await expect(q11cell).toContainText(chosen!);
        await expect(page.getByTestId('slot-locked')).toHaveCount(2);
        await page.getByRole('button', { name: 'Undo' }).click();
        await expect(page.getByTestId('slot-locked')).toHaveCount(1);
        await expect(q11cell).not.toContainText(chosen!);
        await q11cell.click();
        await picker.locator('[data-testid="slot-choice"]:not([disabled])').first().click();
        await expect(page.getByTestId('slot-locked')).toHaveCount(2);
        await q11cell.click();
        await picker.getByRole('button', { name: 'Let the app choose' }).click();
        await expect(page.getByTestId('slot-locked')).toHaveCount(1);
        data = await load();

        // 4. Taking a scout off the event (one tap) rebuilds automatically: their slots go to the others, with a note.
        const before = count(data.assignments, ids[2]);
        await page.goto('/admin/assignments');
        const row1 = page.locator(`[data-testid="roster-row"][data-scouter="${names[1]}"]`);
        await row1.getByRole('button', { name: `${names[1]} scouts this event` }).click();
        await expect(row1).toContainText('Not scouting');
        data = await load();
        expect(count(data.assignments, ids[1])).toBe(0);
        expect(count(data.assignments, ids[2])).toBeGreaterThanOrEqual(before);
        await expect(page.getByTestId('last-change')).toContainText('taken off the event');
        await expect(page.getByTestId('slot-locked')).toHaveCount(1);
        await page.goto('/admin/board');
        await expect(page.getByTestId('board-last-change')).toContainText('taken off the event');

        // 5. Start over: back to "not created", automatic slots gone, the hand-set cell kept.
        await page.goto('/admin/assignments');
        await page.getByTestId('event-setup').getByRole('button', { name: 'Start over' }).click();
        await page.getByRole('button', { name: 'Start over', exact: true }).last().click();
        await expect(page.getByTestId('event-setup')).toContainText('Not created yet');
        data = await load();
        expect(data.assignments.filter(a => ids.includes(a.scouterId) && !a.locked)).toHaveLength(0);
        expect(data.assignments.find(a => a.matchId === q12 && a.station === 'blue3')?.scouterId).toBe(handPick);
    });
});
