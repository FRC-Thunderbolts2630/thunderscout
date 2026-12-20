import type { ReportInput } from '@/app/lib/types';

/*
 * Backup file: the same reports a QR handoff carries, as one small JSON file. A second way to get
 * reports off a phone with no network (AirDrop, Nearby Share, Bluetooth, cable) when there are too
 * many for QR codes. A lead imports it on Manage → Scan QR; the server validates every report.
 */
const APP = 'thunderscout';

export const backupFileName = (now = new Date()) => `thunderscout-reports-${now.toISOString().slice(0, 16).replace(/[:T]/g, '-')}.json`;

export const encodeBackup = (reports: ReportInput[]) => JSON.stringify({ app: APP, v: 1, reports });

/** The reports in a backup file, or null when the text is not one. */
export function parseBackup(text: string): ReportInput[] | null {
    let json: unknown;
    try { json = JSON.parse(text); } catch { return null; }
    const file = json as { app?: unknown; v?: unknown; reports?: unknown };
    if (!file || file.app !== APP || file.v !== 1 || !Array.isArray(file.reports) || file.reports.length === 0) return null;
    const ok = file.reports.every(r => !!r && typeof r === 'object' && typeof (r as ReportInput).id === 'string' && ((r as ReportInput).kind === 'match' || (r as ReportInput).kind === 'pit'));
    return ok ? file.reports as ReportInput[] : null;
}

/** Hand the file to the phone's share sheet, or download it where sharing files is not possible. */
export async function shareOrDownload(text: string, name: string): Promise<'shared' | 'downloaded' | 'cancelled'> {
    const file = new File([text], name, { type: 'application/json' });
    if (navigator.canShare?.({ files: [file] })) {
        try { await navigator.share({ files: [file], title: 'ThunderScout reports' }); return 'shared'; }
        catch (e) { if ((e as Error)?.name === 'AbortError') return 'cancelled'; /* else fall through to a download */ }
    }
    const url = URL.createObjectURL(file);
    const a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    return 'downloaded';
}
