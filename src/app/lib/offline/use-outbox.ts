'use client';

import { useLiveQuery } from 'dexie-react-hooks';
import { db, type OutboxItem } from './db';
import type { MatchReportInput } from '@/app/lib/types';

/** Live outbox rows (all kinds), newest first. */
export function useOutbox(): OutboxItem[] {
    return useLiveQuery(() => db().outbox.orderBy('createdAt').reverse().toArray(), [], []) ?? [];
}

/** Photos not on the server yet, counted per report id (`rejected` ones need attention). */
export function useWaitingPhotos(): Map<string, { waiting: number; rejected: number; error?: string }> {
    const rows = useLiveQuery(() => db().photos.where('status').anyOf('pending', 'rejected').toArray(), [], []) ?? [];
    const map = new Map<string, { waiting: number; rejected: number; error?: string }>();
    for (const p of rows) {
        const entry = map.get(p.reportId) ?? { waiting: 0, rejected: 0 };
        if (p.status === 'rejected') { entry.rejected += 1; entry.error = p.error; } else entry.waiting += 1;
        map.set(p.reportId, entry);
    }
    return map;
}

/** Reports not on the server yet, plus sent pit reports whose photos still wait. */
export function usePendingCount(): number {
    return useLiveQuery(async () => {
        const unsent = await db().outbox.where('status').anyOf('pending', 'uploading', 'auth_required', 'rejected').count();
        const photoReports = [...new Set((await db().photos.where('status').anyOf('pending', 'rejected').toArray()).map(p => p.reportId))];
        if (photoReports.length === 0) return unsent;
        const rows = await db().outbox.bulkGet(photoReports);
        return unsent + rows.filter(r => r?.status === 'synced').length;
    }, [], 0) ?? 0;
}

/** Match reports this device produced for the event (any sync status): used to mark slots as covered. */
export function useMyReports(eventId: number | undefined): { matchKey: string; station: string; teamNumber: number; id: string }[] {
    return useLiveQuery(async () => {
        if (!eventId) return [];
        const rows = await db().outbox.where('eventId').equals(eventId).and(r => r.kind === 'match').toArray();
        return rows.map(r => { const m = r.report as MatchReportInput; return { matchKey: m.matchKey, station: m.station, teamNumber: m.teamNumber, id: r.id }; });
    }, [eventId], []) ?? [];
}

/** Draft ids present on this device. */
export function useDraftIds(): Set<string> {
    const ids = useLiveQuery(() => db().drafts.toCollection().primaryKeys(), [], [] as string[]) ?? [];
    return new Set(ids as string[]);
}

export const matchDraftId = (eventId: number, matchKey: string, station: string) => `${eventId}:${matchKey}:${station}`;
export const pitDraftId = (eventId: number, team: number) => `pit:${eventId}:${team}`;
