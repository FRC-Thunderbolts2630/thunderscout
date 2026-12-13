import { request } from '@playwright/test';
import config from '../playwright.config';
import { cleanupQa, restoreActiveEvent } from './helpers';

// Always remove QA data, even when tests fail midway.
export default async function globalTeardown() {
    const baseURL = config.use?.baseURL as string;
    const ctx = await request.newContext({ baseURL });
    try {
        await cleanupQa(ctx);
        await restoreActiveEvent(ctx);
        console.log('[qa teardown] QA events and scouters removed');
    } catch (e) {
        console.warn('[qa teardown] cleanup failed:', (e as Error).message);
    } finally {
        await ctx.dispose();
    }
}
