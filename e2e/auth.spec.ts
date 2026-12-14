import { test, expect } from '@playwright/test';
import { QA_PIN, apiLogin, bootstrapAdmin, ensureUser, loginAs, qaName, trackConsoleErrors, usernameOf } from './helpers';

test.describe('auth', () => {
    test('signed-out visitors go to login; first sign-in chooses a PIN; a wrong PIN is refused @phone', async ({ page }) => {
        const errors = trackConsoleErrors(page);
        const name = qaName('scouter');
        await ensureUser(page.request, name);
        await page.goto('/settings');
        await expect(page).toHaveURL(/\/login\?next=%2Fsettings/);
        await page.getByLabel('Username').fill('qa.nobody.here');
        await page.getByRole('button', { name: 'Continue' }).click();
        await expect(page.getByText("We don't know that username.")).toBeVisible();
        await page.getByLabel('Username').fill(usernameOf(name));
        await page.getByRole('button', { name: 'Continue' }).click();
        await page.getByLabel('New PIN').fill('2630');
        await page.getByLabel('Repeat PIN').fill('2631');
        await page.getByRole('button', { name: 'Save PIN and sign in' }).click();
        await expect(page.getByText('The two PINs are not the same.')).toBeVisible();
        await page.getByLabel('Repeat PIN').fill('2630');
        await page.getByRole('button', { name: 'Save PIN and sign in' }).click();
        await expect(page).toHaveURL(/\/settings/);
        await expect(page.getByText(name).last()).toBeVisible();
        await expect(page.getByTestId('role-pill')).toHaveText('Scouter');

        await page.getByRole('button', { name: 'Sign out' }).click();
        await page.getByRole('button', { name: 'Sign out' }).last().click();
        await expect(page).toHaveURL(/\/login/);
        // Sign-out is a full page load: typing before it hydrates would be reset by React.
        await page.waitForLoadState('load');
        await page.getByLabel('Username').fill(usernameOf(name));
        await page.getByRole('button', { name: 'Continue' }).click();
        await page.getByLabel('PIN', { exact: true }).fill('9999');
        await page.getByRole('button', { name: 'Sign in' }).click();
        await expect(page.getByText('Wrong PIN. 4 tries left.')).toBeVisible();
        await page.getByLabel('PIN', { exact: true }).fill('2630');
        await page.getByRole('button', { name: 'Sign in' }).click();
        await expect(page).toHaveURL(/\/($|\?)/);
        expect(errors).toEqual([]);
    });

    test('five wrong PINs lock the account; a lead resets it; weak PINs are refused', async ({ request }) => {
        const name = qaName('locked');
        const username = usernameOf(name);
        await apiLogin(request, name);
        await request.post('/api/auth/logout');
        const deviceId = crypto.randomUUID();
        for (let i = 1; i <= 4; i++) expect((await request.post('/api/auth/login', { data: { username, pin: '000000', deviceId } })).status()).toBe(401);
        expect((await request.post('/api/auth/login', { data: { username, pin: '000000', deviceId } })).status()).toBe(423);
        // Locked: even the right PIN is refused.
        expect((await request.post('/api/auth/login', { data: { username, pin: QA_PIN, deviceId } })).status()).toBe(423);

        await apiLogin(request, qaName('lead'), { role: 'lead' });
        const { scouters } = await (await request.get('/api/admin/scouters')).json();
        const id = scouters.find((s: { username: string }) => s.username === username).id;
        expect((await request.post(`/api/admin/scouters/${id}/reset-pin`)).ok()).toBeTruthy();
        await request.post('/api/auth/logout');
        const again = await request.post('/api/auth/login', { data: { username, pin: QA_PIN, deviceId } });
        expect((await again.json()).mustSetPin).toBe(true);
        expect((await request.post('/api/auth/set-pin', { data: { username, newPin: '1111', deviceId } })).status()).toBe(400);
        expect((await request.post('/api/auth/set-pin', { data: { username, newPin: '4821', deviceId } })).ok()).toBeTruthy();
        // A PIN that is already set cannot be replaced without signing in.
        await request.post('/api/auth/logout');
        expect((await request.post('/api/auth/set-pin', { data: { username, newPin: '7777', deviceId } })).status()).toBe(401);
    });

    test('API enforces the session and each role', async ({ request }) => {
        expect((await request.get('/api/events')).status()).toBe(401);
        expect((await request.post('/api/auth/bootstrap', { data: { passcode: 'nope', username: 'qa.x', pin: QA_PIN, deviceId: crypto.randomUUID() } })).status()).toBe(401);

        await apiLogin(request, qaName('scouter'));
        expect((await request.get('/api/events')).status()).toBe(200);
        expect((await request.get('/api/analytics/event')).status()).not.toBe(403);
        expect((await request.get('/api/admin/scouters')).status()).toBe(403);
        expect((await request.get('/api/export/preview')).status()).toBe(403);

        await apiLogin(request, qaName('strategy'), { role: 'strategy' });
        expect((await request.get('/api/export/preview')).status()).not.toBe(403);
        expect((await request.get('/api/admin/scouters')).status()).toBe(403);

        const admin = qaName('admin');
        await bootstrapAdmin(request, admin);
        const { scouters } = await (await request.get('/api/admin/scouters')).json();
        const adminId = scouters.find((s: { username: string }) => s.username === usernameOf(admin)).id;

        const lead = qaName('lead');
        await apiLogin(request, lead, { role: 'lead' });
        expect((await request.get('/api/admin/scouters')).status()).toBe(200);
        expect((await request.get('/api/admin/events')).status()).toBe(403);
        // A lead manages users like the admin, but can never touch an admin account or hand out the admin role.
        const other = qaName('lead2');
        expect((await request.post('/api/admin/scouters', { data: { name: other, username: usernameOf(other), role: 'lead', present: false } })).status()).toBe(201);
        expect((await request.post('/api/admin/scouters', { data: { name: qaName('evil'), role: 'admin' } })).status()).toBe(403);
        expect((await request.post(`/api/admin/scouters/${adminId}/reset-pin`)).status()).toBe(403);
        expect((await request.put(`/api/admin/scouters/${adminId}`, { data: { role: 'scouter' } })).status()).toBe(403);
        const me = await (await request.get('/api/auth/me')).json();
        expect(me.session.role).toBe('lead');
        expect((await request.put(`/api/admin/scouters/${me.session.scouterId}`, { data: { role: 'admin' } })).status()).toBe(403);

        await apiLogin(request, admin, { role: 'admin' });
        expect((await request.get('/api/admin/events')).status()).toBe(200);
        expect((await (await request.get('/api/auth/me')).json()).session.role).toBe('admin');
    });

    test('a role change by the admin applies on the next refresh', async ({ page, request }) => {
        const name = qaName('promoted');
        await loginAs(page, name);
        await page.goto('/picklist');
        await expect(page.getByTestId('role-blocked')).toBeVisible();
        await apiLogin(request, qaName('admin'), { role: 'admin' });
        const { scouters } = await (await request.get('/api/admin/scouters')).json();
        const id = scouters.find((s: { username: string }) => s.username === usernameOf(name)).id;
        expect((await request.put(`/api/admin/scouters/${id}`, { data: { role: 'strategy' } })).ok()).toBeTruthy();
        await page.reload();
        await expect(page.getByTestId('role-blocked')).toHaveCount(0);
        await page.goto('/settings');
        await expect(page.getByTestId('role-pill')).toHaveText('Drive team / strategy');
    });
});
