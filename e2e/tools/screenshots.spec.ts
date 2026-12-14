import { test } from '@playwright/test';
import { loginAs, qaName } from '../helpers';
import { seedEvent } from '../seed';

// Not a test: captures key screens for a visual review. Run with:
//   pnpm exec playwright test e2e/tools/screenshots.spec.ts --project=desktop
const OUT = process.env.SHOT_DIR ?? '/tmp/claude-1001/s/120650754855/scratchpad/shots';
// SHOT_ONLY=home,scout,phone-auto limits the capture to the listed names (the QA skill scopes it to touched pages).
// Every desktop page also has a phone twin named phone-<name> (390×844), e.g. SHOT_ONLY=teams,phone-teams.
const ONLY = process.env.SHOT_ONLY ? new Set(process.env.SHOT_ONLY.split(',').map(s => s.trim()).filter(Boolean)) : null;
const want = (name: string) => !ONLY || ONLY.has(name);

test('capture screens', async ({ page, request, browser }) => {
    test.setTimeout(480_000);
    await seedEvent(request, { simulate: true, label: 'shots' });
    await loginAs(page, qaName('lead'), { admin: true });
    const shots: [string, string][] = [
        ['home', '/'], ['scout', '/scout'], ['matches', '/matches'], ['teams', '/teams'], ['team', '/teams/2630'], ['drive', '/drive-team'],
        ['pit', '/pit'], ['pitform', '/pit/2630'], ['admin', '/admin'], ['board', '/admin/board'], ['event', '/admin/event'], ['scouters', '/admin/scouters'],
        ['assignments', '/admin/assignments'], ['coverage', '/admin/coverage'], ['spr', '/admin/spr'], ['flags', '/admin/flags'], ['export', '/admin/export'], ['uploads', '/uploads'], ['settings', '/settings'], ['leaderboard', '/leaderboard'],
    ];
    for (const [name, url] of shots) {
        if (!want(name)) continue;
        await page.goto(url);
        await page.waitForLoadState('networkidle');
        await page.waitForTimeout(600);
        await page.screenshot({ path: `${OUT}/${name}.png`, fullPage: false });
    }
    const ev = await (await page.request.get('/api/events/active')).json();
    if (want('preview')) { await page.goto(`/matches/${ev.event.key}_qm3`); await page.waitForLoadState('networkidle'); await page.waitForTimeout(600); await page.screenshot({ path: `${OUT}/preview.png` }); }
    // Phone twins (390×844) of every desktop page above, as phone-<name>. "home" is covered by
    // phone-home (scouter) and phone-home-<role> below.
    const twins = [...shots.filter(([n]) => n !== 'home'), ['preview', `/matches/${ev.event.key}_qm3`] as [string, string]].filter(([n]) => want(`phone-${n}`));
    if (twins.length) {
        const c = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
        const tp = await c.newPage();
        await loginAs(tp, qaName('phone-admin'), { role: 'admin' });
        for (const [name, url] of twins) {
            await tp.goto(url); await tp.waitForLoadState('networkidle'); await tp.waitForTimeout(600);
            await tp.screenshot({ path: `${OUT}/phone-${name}.png` });
        }
        await c.close();
    }
    // each role's home on a phone
    for (const role of ['lead', 'strategy', 'admin'] as const) {
        if (!want(`phone-home-${role}`)) continue;
        const c = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
        const rp = await c.newPage();
        await loginAs(rp, qaName(role), { role });
        await rp.waitForLoadState('networkidle'); await rp.waitForTimeout(800);
        await rp.screenshot({ path: `${OUT}/phone-home-${role}.png` });
        await c.close();
    }
    if (want('phone-login')) {
        const c = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
        const lp = await c.newPage(); await lp.goto('/login'); await lp.waitForTimeout(500); await lp.screenshot({ path: `${OUT}/phone-login.png` }); await c.close();
    }
    // phone-sized scouting form
    if (ONLY && ![...ONLY].some(n => n.startsWith('phone-'))) return;
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    const p = await ctx.newPage();
    await loginAs(p, qaName('phone'));
    if (want('phone-home')) { await p.goto('/'); await p.waitForLoadState('networkidle'); await p.waitForTimeout(600); await p.screenshot({ path: `${OUT}/phone-home.png` }); }
    const formStages = ['phone-pregame', 'phone-auto', 'phone-teleop', 'phone-endgame', 'phone-post', 'phone-review'];
    if (formStages.some(want)) {
        await p.goto(`/scout/${ev.event.key}_qm4/red1`); await p.waitForLoadState('networkidle'); await p.waitForTimeout(600);
        if (want('phone-pregame')) await p.screenshot({ path: `${OUT}/phone-pregame.png` });
        await p.getByRole('button', { name: 'Match started' }).click(); await p.waitForTimeout(300); if (want('phone-auto')) await p.screenshot({ path: `${OUT}/phone-auto.png` });
        await p.getByRole('button', { name: 'Next: Teleop' }).click(); await p.waitForTimeout(300); if (want('phone-teleop')) await p.screenshot({ path: `${OUT}/phone-teleop.png` });
        await p.getByRole('button', { name: 'Next: End' }).click(); await p.waitForTimeout(300); if (want('phone-endgame')) await p.screenshot({ path: `${OUT}/phone-endgame.png` });
        await p.getByRole('button', { name: 'Next: Post' }).click(); await p.waitForTimeout(300); if (want('phone-post')) await p.screenshot({ path: `${OUT}/phone-post.png` });
        await p.getByRole('button', { name: 'Next: Review' }).click(); await p.waitForTimeout(300); if (want('phone-review')) await p.screenshot({ path: `${OUT}/phone-review.png` });
    }
    if (want('phone-login')) { await p.context().clearCookies(); await p.goto('/login'); await p.waitForTimeout(600); await p.screenshot({ path: `${OUT}/phone-login.png` }); }
    await ctx.close();
});
