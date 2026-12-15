import { defineConfig, devices } from '@playwright/test';

/*
 * Offline suite: the service worker only exists in production builds, so this runs `next build` into
 * .next-qa (a running `pnpm dev` keeps its .next) and `next start` on its own port, then cuts the
 * network with context.setOffline. Same local Supabase, __qa__ data and global setup/teardown as
 * playwright.config.ts. Run: `pnpm test:e2e:offline` (always through the e2e lock, see the QA skill).
 */
const PORT = Number(process.env.QA_OFFLINE_PORT ?? 3124);
process.env.QA_BASE_URL = `http://localhost:${PORT}`;
const DIST = 'NEXT_DIST_DIR=.next-qa';

export default defineConfig({
    testDir: './e2e/offline',
    workers: 1,
    fullyParallel: false,
    retries: 0,
    timeout: 120_000,
    expect: { timeout: 15_000 },
    reporter: [['list'], ['html', { open: 'never', outputFolder: 'playwright-report-offline' }]],
    outputDir: 'test-results-offline',
    globalSetup: './e2e/global-setup.ts',
    globalTeardown: './e2e/global-teardown.ts',
    use: {
        baseURL: `http://localhost:${PORT}`,
        channel: 'chrome',
        headless: true,
        serviceWorkers: 'allow',
        trace: 'retain-on-failure',
        screenshot: 'only-on-failure',
    },
    projects: [
        { name: 'desktop', use: { viewport: { width: 1600, height: 1000 } } },
        { name: 'phone', use: { ...devices['Pixel 7'], channel: 'chrome' }, grep: /@phone/ },
    ],
    webServer: {
        command: process.env.QA_OFFLINE_SKIP_BUILD
            ? `${DIST} QA_MODE=1 pnpm start --port ${PORT}`
            : `${DIST} pnpm build && ${DIST} QA_MODE=1 pnpm start --port ${PORT}`,
        url: `http://localhost:${PORT}/api/health`,
        reuseExistingServer: true,
        timeout: 420_000,
    },
});
