'use client';

import { useLiveQuery } from 'dexie-react-hooks';
import { db, type OutboxItem } from './db';
import type { MatchReportInput } from '@/app/lib/types';

/** Live outbox rows (all kinds), newest first. */
export function useOutbox(): OutboxItem[] {
    return useLiveQuery(() => db().outbox.orderBy('createdAt').reverse().toArray(), [], []) ?? [];
}

export function usePendingCount(): number {
    return useLiveQuery(async () => db().outbox.where('status').anyOf('pending', 'uploading', 'auth_required', 'rejected').count(), [], 0) ?? 0;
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
