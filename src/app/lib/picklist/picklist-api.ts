'use client';

import { api } from '@/app/lib/client-api';
import type { PicklistInput, PicklistSummary, SavedPicklist } from './types';

/** Browser-side wrapper around /api/picklists (errors are ApiError with `status` and `reason`). */

export type PicklistIndex = { event: { id: number; name: string }; picklists: PicklistSummary[] };

export const listPicklists = (): Promise<PicklistIndex> => api<PicklistIndex>('/api/picklists?event=active');

export const getPicklist = async (id: string): Promise<SavedPicklist> =>
    (await api<{ picklist: SavedPicklist }>(`/api/picklists/${encodeURIComponent(id)}`)).picklist;

export const createPicklist = async (input: PicklistInput): Promise<SavedPicklist> =>
    (await api<{ picklist: SavedPicklist }>('/api/picklists?event=active', { body: input })).picklist;

export async function updatePicklist(id: string, input: PicklistInput, version: number, force = false, opts: { keepalive?: boolean } = {}): Promise<SavedPicklist> {
    const body = { ...input, version, force };
    // keepalive lets the save finish after the page is hidden or closed; browsers cap keepalive bodies
    // at 64 KB, so a bigger list falls back to a normal request.
    const keepalive = !!opts.keepalive && JSON.stringify(body).length < 60_000;
    return (await api<{ picklist: SavedPicklist }>(`/api/picklists/${encodeURIComponent(id)}`, { method: 'PUT', body, keepalive })).picklist;
}

export const deletePicklist = (id: string): Promise<void> => api<void>(`/api/picklists/${encodeURIComponent(id)}`, { method: 'DELETE' });
