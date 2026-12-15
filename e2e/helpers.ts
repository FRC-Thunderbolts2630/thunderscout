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
export const ADMIN_PASSCODE = process.env.ADMIN_PASSCODE ?? fromEnvFile('ADMIN_PASSCODE') ?? 'thunder-admin';
/** One PIN for every QA account (6 digits, valid for every role). */
export const QA_PIN = '263026';
export type QaRole = 'scouter' | 'super_scouter' | 'lead' | 'strategy' | 'admin';

export const qaName = (label: string) => `${QA_PREFIX} ${label} ${Date.now().toString(36)}${Math.random().toString(36).slice(2, 4)}`;
export const usernameOf = (name: string) => name.trim().toLowerCase().replace(/\s+/g, '.').replace(/[^a-z0-9._-]/g, '');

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

type LoginOpts = { role?: QaRole; admin?: boolean; present?: boolean };
const roleOf = (o: LoginOpts): QaRole => o.role ?? (o.admin ? 'admin' : 'scouter');

/** Admin account through the bootstrap passcode; leaves the context signed in as that admin. */
export async function bootstrapAdmin(request: APIRequestContext, name: string) {
    const res = await request.post('/api/auth/bootstrap', { data: { passcode: ADMIN_PASSCODE, username: usernameOf(name), name, pin: QA_PIN, deviceId: crypto.randomUUID() } });
    expect(res.ok(), await res.text()).toBeTruthy();
}

/**
 * Make sure the account exists with the role (created by a throwaway QA admin, as a lead would do it),
 * and leave the context signed out. QA scouters are created "not present" unless asked, so they stay
 * out of automatic assignment.
 */
export async function ensureUser(request: APIRequestContext, name: string, opts: LoginOpts = {}) {
    const role = roleOf(opts);
    if (role === 'admin') await bootstrapAdmin(request, name);
    else {
        await bootstrapAdmin(request, `${QA_PREFIX} boss`);
        const res = await request.post('/api/admin/scouters', { data: { name, username: usernameOf(name), role, present: opts.present ?? false } });
        expect(res.ok() || res.status() === 409, await res.text()).toBeTruthy();
    }
    await request.post('/api/auth/logout');
}

/** Sign in through the UI as `name` with the given role (default scouter): username, then PIN (chosen on first login). */
export async function loginAs(page: Page, name: string, opts: LoginOpts = {}) {
    await ensureUser(page.request, name, opts);
    await useQaEvent(page.request);   // before sign-in: the page it lands on loads the event at once
    await page.goto('/login');
    await page.getByLabel('Username').fill(usernameOf(name));
    await page.getByRole('button', { name: 'Continue' }).click();
    const first = page.getByLabel('New PIN');
    const pin = page.getByLabel('PIN', { exact: true });
    await expect(first.or(pin)).toBeVisible();
    if (await first.isVisible()) {
        await first.fill(QA_PIN);
        await page.getByLabel('Repeat PIN').fill(QA_PIN);
        await page.getByRole('button', { name: 'Save PIN and sign in' }).click();
    } else {
        await pin.fill(QA_PIN);
        await page.getByRole('button', { name: 'Sign in' }).click();
    }
    // Sign-in hashes the PIN and loads the home page: allow for a busy dev server.
    await expect(page).toHaveURL(/\/($|\?)/, { timeout: 30_000 });
}

/*
 * The test's own event. Tests never switch the team-wide active event (people use the same local
 * database while tests run); instead each browser / request context gets the cookie ts_qa_event
 * (server: lib/qa-event.ts), so only the test sees its __qa__ event as the active one.
 */
let qaEventId: number | null = null;
export function setQaEvent(id: number | null) { qaEventId = id; }
/** Apply the current test event to a signed-in context (no-op before any event was seeded). */
export async function useQaEvent(ctx: APIRequestContext) {
    if (qaEventId === null) return;
    const res = await ctx.post('/api/qa/event', { data: { eventId: qaEventId } });
    expect(res.ok(), await res.text()).toBeTruthy();
}

/** API session cookie for request-level tests, as `name` with the given role. */
export async function apiLogin(request: APIRequestContext, name: string, opts: LoginOpts = {}) {
    await ensureUser(request, name, opts);
    await useQaEvent(request);
    const deviceId = crypto.randomUUID();
    const username = usernameOf(name);
    const res = await request.post('/api/auth/login', { data: { username, pin: QA_PIN, deviceId } });
    expect(res.ok(), await res.text()).toBeTruthy();
    if ((await res.json()).mustSetPin) {
        const set = await request.post('/api/auth/set-pin', { data: { username, newPin: QA_PIN, deviceId } });
        expect(set.ok(), await set.text()).toBeTruthy();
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
        const qa = (scouters as { id: number; name: string }[]).filter(s => s.name.startsWith(QA_PREFIX));
        // The janitor removes itself last.
        for (const s of [...qa.filter(s => s.name !== janitor), ...qa.filter(s => s.name === janitor)]) await request.delete(`/api/admin/scouters/${s.id}`);
    }
}

const ACTIVE_FILE = path.join(__dirname, '..', 'test-results', '.active-event.json');

type EventRow = { id: number; key: string; name: string };
const isQaEvent = (e: EventRow) => e.key.startsWith(QA_PREFIX) || e.name.startsWith(QA_PREFIX);

async function listEvents(request: APIRequestContext): Promise<{ events: EventRow[]; activeEventId: number | null } | null> {
    const res = await request.get('/api/admin/events');
    return res.ok() ? res.json() : null;
}

/**
 * Remember which event was active before the suite, so teardown can put it back.
 * Never remembers a QA event: when a run starts while one is still active (an aborted
 * or overlapping run), the event remembered by that earlier run is kept instead.
 */
export async function rememberActiveEvent(request: APIRequestContext) {
    const data = await listEvents(request);
    if (!data) return;
    const active = data.events.find(e => e.id === data.activeEventId);
    if (active && isQaEvent(active)) return;
    fs.mkdirSync(path.dirname(ACTIVE_FILE), { recursive: true });
    fs.writeFileSync(ACTIVE_FILE, JSON.stringify({ activeEventId: active?.id ?? null }));
}

/** Put the remembered event back, only if it still exists and is not a QA event. */
export async function restoreActiveEvent(request: APIRequestContext) {
    let activeEventId: number | null = null;
    try { ({ activeEventId } = JSON.parse(fs.readFileSync(ACTIVE_FILE, 'utf8'))); } catch { return; /* nothing remembered */ }
    if (!activeEventId) return;
    const data = await listEvents(request);
    const target = data?.events.find(e => e.id === activeEventId);
    if (!target || isQaEvent(target)) return;
    await request.put(`/api/admin/events/${activeEventId}`, { data: { setActive: true } });
}
