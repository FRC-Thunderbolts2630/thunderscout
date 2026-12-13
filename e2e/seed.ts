import { expect, type APIRequestContext } from '@playwright/test';
import fs from 'fs';
import path from 'path';
import { apiLogin, qaName } from './helpers';

export type SeededEvent = { id: number; key: string; name: string };

/** Create a manual QA event with the fixture schedule, make it active, optionally simulate reports. */
export async function seedEvent(request: APIRequestContext, opts: { simulate?: boolean; label?: string } = {}): Promise<SeededEvent> {
    await apiLogin(request, `${qaName('seed')}`, { admin: true });
    const name = qaName(opts.label ?? 'event');
    const created = await request.post('/api/admin/events', { data: { source: 'manual', name, year: 2026, setActive: true } });
    expect(created.ok(), await created.text()).toBeTruthy();
    const { event } = await created.json();
    const text = fs.readFileSync(path.join(__dirname, 'fixtures', 'schedule.tsv'), 'utf8');
    const sched = await request.post(`/api/admin/events/${event.id}/schedule`, { data: { text } });
    expect(sched.ok(), await sched.text()).toBeTruthy();
    if (opts.simulate) {
        const sim = await request.post(`/api/admin/events/${event.id}/simulate`);
        expect(sim.ok(), await sim.text()).toBeTruthy();
    }
    return { id: event.id, key: event.key, name };
}
