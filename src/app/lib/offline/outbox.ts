'use client';

import { db, type OutboxItem } from './db';
import type { ReportInput } from '@/app/lib/types';

/** Queue a finished report. Idempotent on report id. */
export async function enqueue(report: ReportInput, label: string): Promise<OutboxItem> {
    const item: OutboxItem = {
        id: report.id, kind: report.kind, eventId: report.eventId, report, status: 'pending', attempts: 0, createdAt: new Date().toISOString(), label,
    };
    await db().outbox.put(item);
    return item;
}

export const retryAll = async () => {
    await db().outbox.where('status').anyOf('rejected', 'auth_required').modify({ status: 'pending', attempts: 0, lastError: undefined });
};

export const retryOne = async (id: string) => {
    await db().outbox.update(id, { status: 'pending', attempts: 0, lastError: undefined });
};

export const removeOne = async (id: string) => {
    await db().outbox.delete(id);
    await db().photos.where('reportId').equals(id).delete();
};

/** Drop synced rows older than 7 days. */
export async function pruneSynced() {
    const cutoff = new Date(Date.now() - 7 * 24 * 3600_000).toISOString();
    const old = await db().outbox.where('status').equals('synced').and(r => (r.syncedAt ?? r.createdAt) < cutoff).primaryKeys();
    if (old.length) await db().outbox.bulkDelete(old);
}
