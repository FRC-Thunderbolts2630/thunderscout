import { expect, type APIRequestContext, type Page } from '@playwright/test';
import fs from 'fs';
import path from 'path';

export const QA_PREFIX = '__qa__';
/** Passcodes come from the environment or, locally, from .env.local (never logged). */
function fromEnvFile(key: string): string | undefined {
    try {
        const line = fs.readFileSync(path.join(__dirname, '..', '.env.local'), 'utf8').split('\n').find(l => l.startsWith(`${key}=`));
        return line ? line.slice(key.length + 1).trim() : undefined;
    } catch { return undefined; }
}
export const TEAM_PASSCODE = process.env.TEAM_PASSCODE ?? fromEnvFile('TEAM_PASSCODE') ?? '2630';
export const ADMIN_PASSCODE = process.env.ADMIN_PASSCODE ?? fromEnvFile('ADMIN_PASSCODE') ?? 'thunder-admin';

export const qaName = (label: string) => `${QA_PREFIX} ${label} ${Date.now().toString(36)}`;

/** Collect console errors and page crashes so a test can assert there were none. */
export function trackConsoleErrors(page: Page): string[] {
    const errors: string[] = [];
    page.on('console', msg => {
        // 401/403 resource logs are expected (wrong passcode, signed-out probes); everything else is a bug.
        if (msg.type() === 'error' && !/favicon|sw\.js|service worker|status of 40[13]/i.test(msg.text())) errors.push(msg.text());
    });
    page.on('pageerror', err => errors.push(err.message));
    return errors;
}

/** Sign in through the UI as `name` (created on the fly), optionally unlocking admin. */
export async function loginAs(page: Page, name: string, opts: { admin?: boolean } = {}) {
    await page.goto('/login');
    await page.getByLabel('Team passcode').fill(TEAM_PASSCODE);
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page.getByRole('heading', { name: 'Who are you?' })).toBeVisible();
    const existing = page.getByRole('radio', { name, exact: true });
    if (await existing.count()) {
        await existing.click();
    } else {
        await page.getByRole('button', { name: "I'm not on the list" }).click();
        await page.getByRole('textbox', { name: 'Your name', exact: true }).fill(name);
    }
    await page.getByRole('button', { name: 'Start scouting' }).click();
    await expect(page).toHaveURL(/\/($|\?)/);
    if (opts.admin) await unlockAdmin(page);
}

export async function unlockAdmin(page: Page) {
    await page.goto('/settings');
    await page.getByRole('button', { name: 'Unlock admin' }).click();
    await page.getByLabel('Admin passcode').fill(ADMIN_PASSCODE);
    await page.getByRole('button', { name: 'Unlock', exact: true }).click();
    await expect(page.getByText('Admin', { exact: true }).first()).toBeVisible();
}

/** API session cookie for request-level tests (scouter or admin). */
export async function apiLogin(request: APIRequestContext, name: string, opts: { admin?: boolean } = {}) {
    const deviceId = crypto.randomUUID();
    const res = await request.post('/api/auth/session', { data: { passcode: TEAM_PASSCODE, scouterName: name, deviceId } });
    expect(res.ok(), await res.text()).toBeTruthy();
    if (opts.admin) {
        const up = await request.post('/api/auth/elevate', { data: { passcode: ADMIN_PASSCODE } });
        expect(up.ok(), await up.text()).toBeTruthy();
    }
}

/** Remove every event and scouter created by the QA suite. */
export async function cleanupQa(request: APIRequestContext) {
    const janitor = qaName('janitor');
    await apiLogin(request, janitor, { admin: true });
    const ev = await request.get('/api/admin/events');
    if (ev.ok()) {
        const { events } = await ev.json();
        for (const e of events as { id: number; key: string; name: string }[]) {
            if (e.key.startsWith(QA_PREFIX) || e.name.startsWith(QA_PREFIX)) await request.delete(`/api/admin/events/${e.id}`);
        }
    }
    const sc = await request.get('/api/admin/scouters');
    if (sc.ok()) {
        const { scouters } = await sc.json();
        for (const s of scouters as { id: number; name: string }[]) {
            if (s.name.startsWith(QA_PREFIX) && s.name !== janitor) await request.delete(`/api/admin/scouters/${s.id}`);
        }
    }
}

const ACTIVE_FILE = path.join(__dirname, '..', 'test-results', '.active-event.json');

/** Remember which event was active before the suite, so teardown can put it back. */
export async function rememberActiveEvent(request: APIRequestContext) {
    const res = await request.get('/api/admin/events');
    if (!res.ok()) return;
    const { activeEventId } = await res.json();
    fs.mkdirSync(path.dirname(ACTIVE_FILE), { recursive: true });
    fs.writeFileSync(ACTIVE_FILE, JSON.stringify({ activeEventId }));
}

export async function restoreActiveEvent(request: APIRequestContext) {
    try {
        const { activeEventId } = JSON.parse(fs.readFileSync(ACTIVE_FILE, 'utf8'));
        if (activeEventId) await request.put(`/api/admin/events/${activeEventId}`, { data: { setActive: true } });
    } catch { /* nothing remembered */ }
}
