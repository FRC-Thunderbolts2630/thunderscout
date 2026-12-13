import { describe, expect, it } from 'vitest';
import { ChunkCollector, encodeReports, parseChunk, CHUNK_SIZE } from './payload';
import type { MatchReportInput } from '@/app/lib/types';

const AT = '2026-12-13T10:00:00.000Z';
const report = (i: number): MatchReportInput => ({
    id: `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`, kind: 'match', eventId: 1, eventKey: '2026isde1', matchKey: `2026isde1_qm${i}`, teamNumber: 2630, station: 'red2',
    gameYear: 2026, formVersion: '2026.1', data: { autoFuel: i, teleopFuel: 40 + i, endClimb: 'l2_side', defense: 'none', robotFreeze: 'none', notes: `note ${(i * 2654435761 % 4294967296).toString(36)} ${(i * 40503 % 65536).toString(16)} fast cycles` },
    flags: [], clientCreatedAt: AT, clientSubmittedAt: AT,
});

describe('QR payload', () => {
    it('round-trips one report in a single chunk', async () => {
        const chunks = await encodeReports([report(1)]);
        expect(chunks).toHaveLength(1);
        const c = parseChunk(chunks[0])!;
        expect(c.index).toBe(1); expect(c.total).toBe(1);
        const col = new ChunkCollector();
        col.add(c);
        const out = await col.decode(c.setId, c.total);
        expect(out).toEqual([report(1)]);
    });

    it('splits big payloads and reassembles out of order', async () => {
        const reports = Array.from({ length: 40 }, (_, i) => report(i));
        const chunks = await encodeReports(reports);
        expect(chunks.length).toBeGreaterThan(1);
        for (const ch of chunks) expect(ch.length).toBeLessThanOrEqual(CHUNK_SIZE + 30);
        const col = new ChunkCollector();
        const parsed = chunks.map(parseChunk).map(c => c!);
        for (const c of [...parsed].reverse()) col.add(c);
        expect(col.isComplete(parsed[0].setId, parsed[0].total)).toBe(true);
        expect(await col.decode(parsed[0].setId, parsed[0].total)).toEqual(reports);
    });

    it('ignores text that is not a chunk', () => {
        expect(parseChunk('https://example.com')).toBeNull();
    });
});
