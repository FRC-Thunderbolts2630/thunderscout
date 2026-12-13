import { test, expect } from '@playwright/test';
import { ADMIN_PASSCODE, TEAM_PASSCODE, apiLogin, loginAs, qaName, trackConsoleErrors } from './helpers';

test.describe('auth', () => {
    test('redirects signed-out visitors to login and back after sign in', async ({ page }) => {
        const errors = trackConsoleErrors(page);
        await page.goto('/settings');
        await expect(page).toHaveURL(/\/login\?next=%2Fsettings/);
        await page.getByLabel('Team passcode').fill('wrong');
        await page.getByRole('button', { name: 'Continue' }).click();
        await expect(page.getByText("That passcode didn't work.")).toBeVisible();
        await page.getByLabel('Team passcode').fill(TEAM_PASSCODE);
        await page.getByRole('button', { name: 'Continue' }).click();
        await page.getByRole('button', { name: "I'm not on the list" }).click();
        const name = qaName('scouter');
        await page.getByRole('textbox', { name: 'Your name', exact: true }).fill(name);
        await page.getByRole('button', { name: 'Start scouting' }).click();
        await expect(page).toHaveURL(/\/settings/);
        await expect(page.getByText(name).first()).toBeVisible();
        expect(errors).toEqual([]);
    });

    test('admin pages ask for the admin passcode, then open', async ({ page }) => {
        await loginAs(page, qaName('lead'));
        await page.goto('/admin');
        await expect(page.getByRole('heading', { name: 'Admin passcode needed' })).toBeVisible();
        await page.getByLabel('Admin passcode').fill('nope');
        await page.getByRole('button', { name: 'Unlock', exact: true }).click();
        await expect(page.getByText("That admin passcode didn't work.")).toBeVisible();
        await page.getByLabel('Admin passcode').fill(ADMIN_PASSCODE);
        await page.getByRole('button', { name: 'Unlock', exact: true }).click();
        await expect(page.getByRole('heading', { name: 'Admin', level: 1 })).toBeVisible();
        await expect(page.getByRole('link', { name: /^Event/ }).first()).toBeVisible();
    });

    test('API enforces session and role', async ({ request }) => {
        const anon = await request.get('/api/events');
        expect(anon.status()).toBe(401);
        await apiLogin(request, qaName('api'));
        expect((await request.get('/api/events')).status()).toBe(200);
        expect((await request.get('/api/admin/events')).status()).toBe(403);
        await apiLogin(request, qaName('api'), { admin: true });
        expect((await request.get('/api/admin/events')).status()).toBe(200);
        const me = await (await request.get('/api/auth/me')).json();
        expect(me.session.role).toBe('admin');
    });
});
