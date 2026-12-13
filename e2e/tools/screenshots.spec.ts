import { test } from '@playwright/test';
import { loginAs, qaName } from '../helpers';
import { seedEvent } from '../seed';

// Not a test: captures key screens for a visual review. Run with:
//   pnpm exec playwright test e2e/tools/screenshots.spec.ts --project=desktop
const OUT = process.env.SHOT_DIR ?? '/tmp/claude-1001/s/120650754855/scratchpad/shots';

test('capture screens', async ({ page, request, browser }) => {
    test.setTimeout(240_000);
    await seedEvent(request, { simulate: true, label: 'shots' });
    await loginAs(page, qaName('lead'), { admin: true });
    const shots: [string, string][] = [
        ['home', '/'], ['scout', '/scout'], ['matches', '/matches'], ['teams', '/teams'], ['team', '/teams/2630'], ['drive', '/drive-team'],
        ['pit', '/pit'], ['pitform', '/pit/2630'], ['admin', '/admin'], ['event', '/admin/event'], ['scouters', '/admin/scouters'],
        ['assignments', '/admin/assignments'], ['coverage', '/admin/coverage'], ['spr', '/admin/spr'], ['flags', '/admin/flags'], ['export', '/admin/export'], ['uploads', '/uploads'], ['settings', '/settings'],
    ];
    for (const [name, url] of shots) {
        await page.goto(url);
        await page.waitForLoadState('networkidle');
        await page.waitForTimeout(600);
        await page.screenshot({ path: `${OUT}/${name}.png`, fullPage: false });
    }
    const ev = await (await page.request.get('/api/events/active')).json();
    await page.goto(`/matches/${ev.event.key}_qm3`); await page.waitForLoadState('networkidle'); await page.waitForTimeout(600);
    await page.screenshot({ path: `${OUT}/preview.png` });
    // phone-sized scouting form
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    const p = await ctx.newPage();
    await loginAs(p, qaName('phone'));
    await p.goto('/'); await p.waitForLoadState('networkidle'); await p.waitForTimeout(600); await p.screenshot({ path: `${OUT}/phone-home.png` });
    await p.goto(`/scout/${ev.event.key}_qm4/red1`); await p.waitForLoadState('networkidle'); await p.waitForTimeout(600); await p.screenshot({ path: `${OUT}/phone-pregame.png` });
    await p.getByRole('button', { name: 'Match started' }).click(); await p.waitForTimeout(300); await p.screenshot({ path: `${OUT}/phone-auto.png` });
    await p.getByRole('button', { name: 'Next: Teleop' }).click(); await p.waitForTimeout(300); await p.screenshot({ path: `${OUT}/phone-teleop.png` });
    await p.getByRole('button', { name: 'Next: End' }).click(); await p.waitForTimeout(300); await p.screenshot({ path: `${OUT}/phone-endgame.png` });
    await p.getByRole('button', { name: 'Next: Post' }).click(); await p.waitForTimeout(300); await p.screenshot({ path: `${OUT}/phone-post.png` });
    await p.getByRole('button', { name: 'Next: Review' }).click(); await p.waitForTimeout(300); await p.screenshot({ path: `${OUT}/phone-review.png` });
    await p.goto('/login'); await p.waitForTimeout(600); await p.screenshot({ path: `${OUT}/phone-login.png` });
    await ctx.close();
});
