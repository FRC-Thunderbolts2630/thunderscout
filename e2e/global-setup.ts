import { request } from '@playwright/test';
import config from '../playwright.config';
import { cleanupQa, rememberActiveEvent } from './helpers';

// Start from a clean slate even if a previous run was aborted.
export default async function globalSetup() {
    // The offline suite (playwright.offline.config.ts) runs a production server on its own port.
    const baseURL = process.env.QA_BASE_URL ?? (config.use?.baseURL as string);
    const ctx = await request.newContext({ baseURL });
    try {
        const health = await ctx.get('/api/health');
        if (!health.ok()) return;
        await cleanupQa(ctx);
        await rememberActiveEvent(ctx);
    } catch (e) {
        console.warn('[qa setup] cleanup skipped:', (e as Error).message);
    } finally {
        await ctx.dispose();
    }
}
