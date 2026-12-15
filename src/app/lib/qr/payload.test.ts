import { describe, expect, it } from 'vitest';
import QRCode from 'qrcode';
import jsQR from 'jsqr';
import { ChunkCollector, encodeReports, parseChunk, CHUNK_SIZE, encodeAck, parseAck, scanKind } from './payload';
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

/** Draw a QR string the way the handoff dialog does (error correction L) and read it back with jsQR. */
function scan(text: string): string | null {
    const qr = QRCode.create(text, { errorCorrectionLevel: 'L' });
    const n = qr.modules.size, scale = 4, quiet = 4, size = (n + quiet * 2) * scale;
    const px = new Uint8ClampedArray(size * size * 4).fill(255);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        if (!qr.modules.get(y, x)) continue;
        for (let dy = 0; dy < scale; dy++) for (let dx = 0; dx < scale; dx++) {
            const o = (((y + quiet) * scale + dy) * size + (x + quiet) * scale + dx) * 4;
            px[o] = px[o + 1] = px[o + 2] = 0;
        }
    }
    return jsQR(px, size, size)?.data ?? null;
}

describe('QR codes scan back', () => {
    it('a full-size chunk fits in one code and reads back exactly', async () => {
        const reports = Array.from({ length: 40 }, (_, i) => report(i));
        const chunks = await encodeReports(reports);
        const longest = chunks.reduce((a, b) => (b.length > a.length ? b : a));
        expect(longest.length).toBeGreaterThan(CHUNK_SIZE);
        expect(scan(longest)).toBe(longest);
    });

    it('a multi-code set scanned in any order rebuilds the reports', async () => {
        const reports = Array.from({ length: 40 }, (_, i) => report(i));
        const chunks = await encodeReports(reports);
        expect(chunks.length).toBeGreaterThanOrEqual(2);
        const col = new ChunkCollector();
        for (const ch of [...chunks].reverse()) col.add(parseChunk(scan(ch)!)!);
        const first = parseChunk(chunks[0])!;
        expect(await col.decode(first.setId, first.total)).toEqual(reports);
    });

    it('a confirmation code for 25 reports scans back', () => {
        const ids = Array.from({ length: 25 }, (_, i) => report(i).id);
        const ack = encodeAck(ids);
        expect(parseAck(scan(ack)!)).toEqual(ids);
    });
});

describe('lead confirmation code', () => {
    it('round-trips ids and tells codes apart', () => {
        const ids = [report(1).id, report(2).id];
        const ack = encodeAck(ids);
        expect(parseAck(ack)).toEqual(ids);
        expect(scanKind(ack)).toBe('ack');
        expect(scanKind('TS|abc123|1/1|xyz')).toBe('chunk');
        expect(scanKind('hello')).toBe('unknown');
    });

    it('rejects garbage', () => {
        expect(parseAck('TSACK|')).toBeNull();
        expect(parseAck('TSACK|not an id!')).toBeNull();
        expect(parseAck('https://example.com')).toBeNull();
    });

    it('a partial set is not complete', async () => {
        const chunks = await encodeReports(Array.from({ length: 40 }, (_, i) => report(i)));
        const col = new ChunkCollector();
        const c = parseChunk(chunks[0])!;
        col.add(c);
        expect(col.isComplete(c.setId, c.total)).toBe(false);
        await expect(col.decode(c.setId, c.total)).rejects.toThrow('incomplete');
    });
});
