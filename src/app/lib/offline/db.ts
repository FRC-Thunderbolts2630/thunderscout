'use client';

import Dexie, { type EntityTable } from 'dexie';
import type { EventBundle, ReportInput } from '@/app/lib/types';

export type StoredBundle = { key: 'active' | `event:${number}`; bundle: EventBundle; storedAt: string };

export type Draft = {
    id: string;                 // `${eventId}:${matchKey}:${station}` for match drafts, `pit:${eventId}:${team}` for pit drafts
    kind: 'match' | 'pit';
    eventId: number;
    matchKey?: string;
    station?: string;
    teamNumber: number;
    answers: Record<string, unknown>;
    stage?: string;
    startedAt?: string;
    updatedAt: string;
};

export type OutboxStatus = 'pending' | 'uploading' | 'synced' | 'rejected' | 'auth_required';

export type OutboxItem = {
    id: string;                 // report client uuid
    kind: 'match' | 'pit';
    eventId: number;
    report: ReportInput;
    status: OutboxStatus;
    attempts: number;
    lastError?: string;
    createdAt: string;
    syncedAt?: string;
    /** Human summary for the uploads list: "Q14 · R2 · 1690". */
    label: string;
    /** Who wrote it: only that account uploads it from this phone (a shared phone must not re-credit it). */
    scouterId?: number;
    scouterName?: string;
    /** QR handoff: shown to a lead, and confirmed when the scouter scans the lead's confirmation code. */
    handoff?: { shownAt: string; confirmedAt?: string };
};

/** A pit photo. `pending` waits for its report to reach the server, then uploads on its own; `rejected` was refused (too large). */
export type StoredPhoto = { id: string; reportId: string; blob: Blob; status: 'pending' | 'uploaded' | 'rejected'; path?: string; error?: string; createdAt: string };

/** Small key/value facts the service worker needs (it has no localStorage): `session` = signed-in scouter id. */
export type MetaRow = { key: string; value: unknown };

class ThunderScoutDb extends Dexie {
    bundles!: EntityTable<StoredBundle, 'key'>;
    drafts!: EntityTable<Draft, 'id'>;
    outbox!: EntityTable<OutboxItem, 'id'>;
    photos!: EntityTable<StoredPhoto, 'id'>;
    meta!: EntityTable<MetaRow, 'key'>;

    constructor() {
        super('thunderscout');
        this.version(1).stores({
            bundles: 'key',
            drafts: 'id, kind, eventId, updatedAt',
            outbox: 'id, status, kind, eventId, createdAt',
            photos: 'id, reportId, status',
        });
        this.version(2).stores({ meta: 'key' });
    }
}

let instance: ThunderScoutDb | null = null;
/** Lazily created so server rendering never touches IndexedDB. */
export function db(): ThunderScoutDb {
    if (!instance) instance = new ThunderScoutDb();
    return instance;
}
