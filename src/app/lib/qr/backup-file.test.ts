import { describe, expect, it } from 'vitest';
import { encodeBackup, parseBackup } from './backup-file';
import type { ReportInput } from '@/app/lib/types';

const report = { id: '00000000-0000-4000-8000-000000000001', kind: 'match', eventId: 1 } as unknown as ReportInput;

describe('backup file', () => {
    it('round-trips reports', () => {
        expect(parseBackup(encodeBackup([report]))).toEqual([report]);
    });
    it('refuses anything that is not a ThunderScout backup', () => {
        expect(parseBackup('not json')).toBeNull();
        expect(parseBackup('{"reports":[]}')).toBeNull();
        expect(parseBackup(JSON.stringify({ app: 'thunderscout', v: 1, reports: [] }))).toBeNull();
        expect(parseBackup(JSON.stringify({ app: 'thunderscout', v: 1, reports: [{ kind: 'match' }] }))).toBeNull();
        expect(parseBackup(JSON.stringify({ app: 'other', v: 1, reports: [report] }))).toBeNull();
    });
});
