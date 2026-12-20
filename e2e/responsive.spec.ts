import { test, expect, type Page } from '@playwright/test';
import { apiLogin, qaName, trackConsoleErrors } from './helpers';
import { seedEvent, type SeededEvent } from './seed';

/*
 * Layout check on every key page, at desktop size (1600×1000, "desktop" project) and on a phone
 * (Pixel 7, "phone" project; every test here is tagged @phone so it runs in both). A failure names
 * the page and the element, e.g. "teams @ phone: TABLE.min-w-[900px] ends at 980px (viewport 412)".
 *
 * What fails:
 *  - the page itself scrolls sideways;
 *  - a visible element ends outside the viewport and is not inside a horizontal scroll container
 *    (tables may scroll inside their own box, that is fine);
 *  - content (a column, label or control) is cut off by an overflow-hidden card; decoration
 *    (aria-hidden, pointer-events none) and ellipsis truncation are allowed;
 *  - on the phone, a control in view is smaller than 40×40 px (inline links inside text excluded);
 *  - console errors.
 */

/** The seeded event plus a picklist made for it (the editor needs an id). */
type Ctx = SeededEvent & { picklistId: string };
type Route = { name: string; path: (ev: Ctx) => string };
const ROUTES: Route[] = [
    { name: 'home', path: () => '/' },
    { name: 'scout', path: () => '/scout' },
    { name: 'match form', path: ev => `/scout/${ev.key}_qm4/red1` },
    { name: 'pit form', path: () => '/pit/2630' },
    { name: 'matches', path: () => '/matches' },
    { name: 'match preview', path: ev => `/matches/${ev.key}_qm3` },
    { name: 'teams', path: () => '/teams' },
    { name: 'team', path: () => '/teams/2630' },
    { name: 'compare', path: () => '/compare?teams=2630,1690' },
    { name: 'picklists', path: () => '/picklist' },
    { name: 'picklist', path: ev => `/picklist/${ev.picklistId}` },
    { name: 'drive team', path: () => '/drive-team' },
    { name: 'leaderboard', path: () => '/leaderboard' },
    { name: 'settings', path: () => '/settings' },
    { name: 'users', path: () => '/admin/scouters' },
    { name: 'assignments', path: () => '/admin/assignments' },
    { name: 'board', path: () => '/admin/board' },
    { name: 'coverage', path: () => '/admin/coverage' },
    { name: 'event', path: () => '/admin/event' },
];

type Problem = { kind: 'page-scroll' | 'overflow' | 'small-target'; what: string };

/** Runs in the page: returns layout problems (pure DOM, no app knowledge). */
async function findProblems(page: Page, checkTargets: boolean): Promise<Problem[]> {
    return page.evaluate((checkTargets) => {
        const seen = new Set<Element>();
        const vw = window.innerWidth;
        const out: { kind: 'page-scroll' | 'overflow' | 'small-target'; what: string }[] = [];
        const label = (el: Element) => {
            const name = (el.getAttribute('aria-label') ?? (el as HTMLElement).innerText ?? '').trim().replace(/\s+/g, ' ').slice(0, 40);
            const cls = (el.getAttribute('class') ?? '').split(/\s+/).filter(c => /^(min-)?w-|grid-cols|flex|table/.test(c)).slice(0, 3).join('.');
            return `${el.tagName}${cls ? '.' + cls : ''}${name ? ` "${name}"` : ''}`;
        };
        const visible = (el: Element) => {
            const s = getComputedStyle(el);
            if (s.display === 'none' || s.visibility === 'hidden' || Number(s.opacity) === 0) return false;
            const r = el.getBoundingClientRect();
            return r.width > 0 && r.height > 0;
        };
        // Nearest ancestor that scrolls or clips horizontally. Scrolling is fine (the user can reach the
        // content); clipping is only fine for decoration, so clipped content is reported separately.
        const boxOf = (el: Element): { el: Element; scrolls: boolean } | null => {
            for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
                const ox = getComputedStyle(p).overflowX;
                if (ox === 'auto' || ox === 'scroll') return { el: p, scrolls: true };
                if (ox === 'hidden' || ox === 'clip') return { el: p, scrolls: false };
            }
            return null;
        };
        const decorative = (el: Element) => !!el.closest('[aria-hidden="true"]') || getComputedStyle(el).pointerEvents === 'none';
        const content = (el: Element) => /^(TABLE|TH|TD|BUTTON|A|INPUT|SELECT|IMG|SVG|LABEL)$/i.test(el.tagName)
            || Array.from(el.childNodes).some(n => n.nodeType === 3 && (n.textContent ?? '').trim() !== '');

        const sw = document.documentElement.scrollWidth;
        if (sw > vw + 1) out.push({ kind: 'page-scroll', what: `page is ${sw}px wide (viewport ${vw})` });

        const all = Array.from(document.body.querySelectorAll('*'));
        for (const el of all) {
            if (!visible(el)) continue;
            const r = el.getBoundingClientRect();
            const box = boxOf(el);
            if (box) {
                // Clipped content: a column, label or control cut off by an overflow-hidden card.
                if (!box.scrolls && content(el) && !decorative(el)) {
                    const b = box.el.getBoundingClientRect();
                    const truncates = getComputedStyle(el).textOverflow === 'ellipsis';
                    // report only the outermost clipped element (the table, not every cell in it)
                    let reported = false;
                    for (let p = el.parentElement; p && p !== box.el; p = p.parentElement) if (seen.has(p)) { reported = true; break; }
                    if (!reported && !truncates && (r.right > b.right + 2 || r.left < b.left - 2)) {
                        seen.add(el);
                        out.push({ kind: 'overflow', what: `${label(el)} is cut off by ${label(box.el)} (ends at ${Math.round(r.right)}px, box ends at ${Math.round(b.right)}px)` });
                    }
                }
                continue;
            }
            if (r.right > vw + 1 || r.left < -1) {
                // report the outermost offender only
                if (el.parentElement && seen.has(el.parentElement)) { seen.add(el); continue; }
                seen.add(el);
                out.push({ kind: 'overflow', what: `${label(el)} spans ${Math.round(r.left)}..${Math.round(r.right)}px (viewport ${vw})` });
            }
        }

        if (checkTargets) {
            const vh = window.innerHeight;
            for (const el of Array.from(document.querySelectorAll('button, a[href], [role="tab"], [role="switch"], input:not([type="hidden"]), select'))) {
                if (!visible(el)) continue;
                const r = el.getBoundingClientRect();
                if (r.bottom < 0 || r.top > vh || r.right < 0 || r.left > vw) continue; // only what is on screen
                // inline links inside running text are exempt (WCAG 2.5.8 inline exception)
                if (el.tagName === 'A' && el.closest('p, li, dd') && getComputedStyle(el).display === 'inline') continue;
                if (el.closest('[aria-hidden="true"], [inert]')) continue;
                if (Math.round(r.width) < 40 || Math.round(r.height) < 40) out.push({ kind: 'small-target', what: `${label(el)} is ${Math.round(r.width)}×${Math.round(r.height)}px` });
            }
        }
        return out;
    }, checkTargets);
}

test.describe('responsive layout', () => {
    // One sign-in and one seeded event per size; every page is its own step, and every problem is a
    // soft failure naming page, size and element, so one run lists everything that is wrong.
    test('every key page fits the screen @phone', async ({ page, request }, info) => {
        test.setTimeout(600_000);
        const errors = trackConsoleErrors(page);
        const phone = info.project.name === 'phone';
        const seeded = await seedEvent(request, { simulate: true, label: 'responsive' });
        await apiLogin(page.request, qaName('responsive'), { role: 'admin' }); // page.request shares the page's cookies
        const list = await page.request.post('/api/picklists', { data: { name: qaName('layout'), data: [], sortOrder: 'Picklist Order', sortDirection: 'asc', computedColumns: [] } });
        expect(list.status(), await list.text()).toBe(201);
        const ev: Ctx = { ...seeded, picklistId: (await list.json()).picklist.id };
        // RESP_ONLY="teams,match preview" limits the run to those pages (the QA skill uses it for touched pages).
        const only = process.env.RESP_ONLY ? new Set(process.env.RESP_ONLY.split(',').map(x => x.trim())) : null;
        for (const route of ROUTES.filter(r => !only || only.has(r.name))) {
            await test.step(route.name, async () => {
                const at = `${route.name} @ ${info.project.name}`;
                await page.goto(route.path(ev), { waitUntil: 'domcontentloaded' });
                // Ready = no loading skeletons left (networkidle is slow: some pages poll).
                await page.waitForFunction(() => !document.querySelector('[aria-busy="true"]'), undefined, { timeout: 20_000 }).catch(() => {});
                expect.soft(await page.getByTestId('role-blocked').count(), `${at}: page blocked for admin`).toBe(0);
                await page.waitForTimeout(500); // let fonts and data settle
                const problems = await findProblems(page, phone);
                expect.soft(problems.filter(p => p.kind === 'page-scroll').map(p => `${at}: ${p.what}`), 'the page must not scroll sideways').toEqual([]);
                expect.soft(problems.filter(p => p.kind === 'overflow').map(p => `${at}: ${p.what}`), 'content outside the viewport or cut off (wrap it or give it its own scroll box)').toEqual([]);
                if (phone) expect.soft(problems.filter(p => p.kind === 'small-target').map(p => `${at}: ${p.what}`), 'controls must be at least 40×40 px on a phone').toEqual([]);
            });
        }
        expect(errors).toEqual([]);
    });
});
