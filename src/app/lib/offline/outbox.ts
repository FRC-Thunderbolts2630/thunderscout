'use client';

import { db, type OutboxItem } from './db';
import type { ReportInput } from '@/app/lib/types';

export type Author = { id: number; name: string };

/**
 * Queue a finished report. Idempotent on report id. `author` is who wrote it: only that account uploads
 * it from this phone. A lead relaying a QR handoff passes the report with `source: 'qr'`.
 */
export async function enqueue(report: ReportInput, label: string, author?: Author | null): Promise<OutboxItem> {
    const prev = await db().outbox.get(report.id);
    const item: OutboxItem = {
        id: report.id, kind: report.kind, eventId: report.eventId, report, status: 'pending', attempts: 0, createdAt: prev?.createdAt ?? new Date().toISOString(), label,
        scouterId: author?.id, scouterName: author?.name,
    };
    await db().outbox.put(item);
    return item;
}

/** Statuses that still have to reach the server. */
export const UNSENT: OutboxItem['status'][] = ['pending', 'uploading', 'auth_required', 'rejected'];
export const isUnsent = (row: OutboxItem) => UNSENT.includes(row.status);

/** The QR code for these rows was shown to a lead (closing the dialog, or leaving the Saved screen). */
export async function markHandoffShown(ids: string[]) {
    const now = new Date().toISOString();
    await db().outbox.where('id').anyOf(ids).modify((row: OutboxItem) => {
        if (isUnsent(row) && !row.handoff) row.handoff = { shownAt: now };
    });
}

/** The scouter scanned the lead's confirmation: the lead has these reports. Returns how many matched. */
export async function markHandoffConfirmed(ids: string[]): Promise<number> {
    const now = new Date().toISOString();
    return db().outbox.where('id').anyOf(ids).modify((row: OutboxItem) => {
        row.handoff = { shownAt: row.handoff?.shownAt ?? now, confirmedAt: now };
    });
}

export const retryAll = async () => {
    await db().outbox.where('status').anyOf('rejected', 'auth_required').modify({ status: 'pending', attempts: 0, lastError: undefined });
    await db().photos.where('status').equals('rejected').modify({ status: 'pending', error: undefined });
};

export const retryOne = async (id: string) => {
    await db().outbox.where('id').equals(id).and(isUnsent).modify({ status: 'pending', attempts: 0, lastError: undefined });
    await db().photos.where('reportId').equals(id).and(p => p.status === 'rejected').modify({ status: 'pending', error: undefined });
};

export const removeOne = async (id: string) => {
    await db().outbox.delete(id);
    await db().photos.where('reportId').equals(id).delete();
};

/** Drop synced rows older than 7 days, with their uploaded photos. A row whose photos still wait is kept. */
export async function pruneSynced() {
    const cutoff = new Date(Date.now() - 7 * 24 * 3600_000).toISOString();
    const old = await db().outbox.where('status').equals('synced').and(r => (r.syncedAt ?? r.createdAt) < cutoff).primaryKeys();
    if (!old.length) return;
    const waiting = new Set((await db().photos.where('reportId').anyOf(old).and(p => p.status !== 'uploaded').toArray()).map(p => p.reportId));
    const drop = old.filter(id => !waiting.has(id));
    await db().outbox.bulkDelete(drop);
    await db().photos.where('reportId').anyOf(drop).delete();
}
