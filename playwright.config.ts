import { defineConfig, devices } from '@playwright/test';

const PORT = Number(process.env.QA_PORT ?? 3123);

// End-to-end QA for ThunderScout. Runs against the real Supabase project from
// .env.local; every event/scouter the tests create is prefixed "__qa__" and
// removed in global-teardown.ts.
export default defineConfig({
    testDir: './e2e',
    // e2e/offline needs a production build with the service worker: playwright.offline.config.ts.
    testIgnore: process.env.SHOTS ? ['**/offline/**'] : ['**/tools/**', '**/offline/**'],
    workers: 1,                // tests share one database
    fullyParallel: false,
    retries: 0,
    timeout: 60_000,
    expect: { timeout: 10_000 },
    reporter: [['list'], ['html', { open: 'never', outputFolder: 'playwright-report' }]],
    globalSetup: './e2e/global-setup.ts',
    globalTeardown: './e2e/global-teardown.ts',
    use: {
        baseURL: `http://localhost:${PORT}`,
        channel: 'chrome',     // use the installed Google Chrome, no browser download
        headless: true,
        trace: 'retain-on-failure',
        screenshot: 'only-on-failure',
    },
    projects: [
        { name: 'desktop', use: { viewport: { width: 1600, height: 1000 } } },
        { name: 'phone', use: { ...devices['Pixel 7'], channel: 'chrome' }, grep: /@phone/ },
    ],
    webServer: {
        command: `pnpm dev --port ${PORT}`,
        url: `http://localhost:${PORT}/api/health`,
        reuseExistingServer: true,
        timeout: 120_000,
    },
});
