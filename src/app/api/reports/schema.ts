import { z } from 'zod';

const station = z.enum(['red1', 'red2', 'red3', 'blue1', 'blue2', 'blue3']);
const iso = z.string().datetime({ offset: true });
const scouterRef = z.object({ id: z.number().int().positive(), name: z.string().min(1).max(40) }).optional();

export const matchReportInputSchema = z.object({
    id: z.string().uuid(),
    kind: z.literal('match'),
    eventId: z.number().int().positive(),
    eventKey: z.string().max(80),
    matchKey: z.string().min(1).max(80),
    teamNumber: z.number().int().positive().max(99999),
    station,
    gameYear: z.number().int(),
    formVersion: z.string().max(20),
    data: z.record(z.unknown()),
    flags: z.array(z.string().max(200)).max(20).default([]),
    timing: z.object({ startedAt: iso.optional(), activeSeconds: z.number().min(0).optional() }).optional(),
    clientCreatedAt: iso,
    clientSubmittedAt: iso,
    source: z.enum(['device', 'qr']).optional(),
    scouter: scouterRef,
});

export const pitReportInputSchema = z.object({
    id: z.string().uuid(),
    kind: z.literal('pit'),
    eventId: z.number().int().positive(),
    eventKey: z.string().max(80),
    teamNumber: z.number().int().positive().max(99999),
    gameYear: z.number().int(),
    formVersion: z.string().max(20),
    data: z.record(z.unknown()),
    photos: z.array(z.string().max(300)).max(8).default([]),
    clientCreatedAt: iso,
    clientSubmittedAt: iso,
    source: z.enum(['device', 'qr']).optional(),
    scouter: scouterRef,
});

export const reportInputSchema = z.discriminatedUnion('kind', [matchReportInputSchema, pitReportInputSchema]);

export const batchSchema = z.object({
    reports: z.array(z.unknown()).min(1).max(25),
});

export type BatchResult = { id: string; status: 'ok' | 'duplicate' | 'rejected'; reason?: string; /** The server failed, not the report: the phone keeps it queued and sends it again. */ retryable?: boolean; flags?: string[]; serverStatus?: string };
