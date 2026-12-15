import type { ReportInput } from '@/app/lib/types';

/*
 * QR handoff payload: reports -> JSON -> deflate -> base64url -> chunks.
 * Each chunk is `TS|<setId>|<i>/<n>|<data>` so a scanner can reassemble in any order.
 */
export const CHUNK_SIZE = 1200;
const PREFIX = 'TS';

const b64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromB64url = (s: string) => { const b = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4)); return Uint8Array.from(b, c => c.charCodeAt(0)); };

async function deflate(text: string): Promise<Uint8Array> {
    const cs = new CompressionStream('deflate');
    const writer = cs.writable.getWriter();
    writer.write(new TextEncoder().encode(text)); writer.close();
    return new Uint8Array(await new Response(cs.readable).arrayBuffer());
}
async function inflate(bytes: Uint8Array): Promise<string> {
    const ds = new DecompressionStream('deflate');
    const writer = ds.writable.getWriter();
    writer.write(bytes as BufferSource); writer.close();
    return new Response(ds.readable).text();
}

export async function encodeReports(reports: ReportInput[]): Promise<string[]> {
    const setId = Math.random().toString(36).slice(2, 8);
    const data = b64url(await deflate(JSON.stringify({ v: 1, reports })));
    const n = Math.max(1, Math.ceil(data.length / CHUNK_SIZE));
    return Array.from({ length: n }, (_, i) => `${PREFIX}|${setId}|${i + 1}/${n}|${data.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE)}`);
}

export type Chunk = { setId: string; index: number; total: number; data: string };

export function parseChunk(text: string): Chunk | null {
    const m = /^TS\|([a-z0-9]+)\|(\d+)\/(\d+)\|(.+)$/s.exec(text.trim());
    if (!m) return null;
    return { setId: m[1], index: Number(m[2]), total: Number(m[3]), data: m[4] };
}

/** Collects chunks per set; returns the decoded reports once a set is complete. */
export class ChunkCollector {
    private sets = new Map<string, Map<number, string>>();
    add(chunk: Chunk): { setId: string; have: number; total: number } {
        const set = this.sets.get(chunk.setId) ?? new Map<number, string>();
        set.set(chunk.index, chunk.data);
        this.sets.set(chunk.setId, set);
        return { setId: chunk.setId, have: set.size, total: chunk.total };
    }
    isComplete(setId: string, total: number) { return (this.sets.get(setId)?.size ?? 0) >= total; }
    async decode(setId: string, total: number): Promise<ReportInput[]> {
        const set = this.sets.get(setId);
        if (!set || set.size < total) throw new Error('incomplete');
        const data = Array.from({ length: total }, (_, i) => set.get(i + 1) ?? '').join('');
        const json = JSON.parse(await inflate(fromB64url(data))) as { v: number; reports: ReportInput[] };
        this.sets.delete(setId);
        return json.reports;
    }
}

/*
 * Confirmation code a lead shows back to the scouter once the handed-off reports are stored on the
 * lead's phone: `TSACK|<id>,<id>,...`. The scouter scans it and the rows show "Lead has it".
 */
const ACK_PREFIX = 'TSACK|';
const UUIDish = /^[0-9a-f-]{8,64}$/i;

export const encodeAck = (ids: string[]) => ACK_PREFIX + ids.join(',');

export function parseAck(text: string): string[] | null {
    const t = text.trim();
    if (!t.startsWith(ACK_PREFIX)) return null;
    const ids = t.slice(ACK_PREFIX.length).split(',').map(s => s.trim()).filter(Boolean);
    return ids.length && ids.every(id => UUIDish.test(id)) ? ids : null;
}

/** What a scanned text is: part of a report set, a lead's confirmation, or something else. */
export type ScanKind = 'chunk' | 'ack' | 'unknown';
export const scanKind = (text: string): ScanKind => (parseChunk(text) ? 'chunk' : parseAck(text) ? 'ack' : 'unknown');
