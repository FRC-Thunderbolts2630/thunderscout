/** Shared formatting helpers (client-safe). */

export const fmtTime = (iso: string | null | undefined, tz?: string | null): string => {
    if (!iso) return '';
    try {
        return new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: tz ?? undefined }).format(new Date(iso));
    } catch {
        return new Date(iso).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
    }
};

export const fmtDate = (iso: string | null | undefined): string => {
    if (!iso) return '';
    const d = new Date(iso.length === 10 ? `${iso}T00:00:00` : iso);
    return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
};

export const fmtRelative = (iso: string | null | undefined): string => {
    if (!iso) return 'never';
    const diff = Date.now() - new Date(iso).getTime();
    const m = Math.round(diff / 60_000);
    if (m < 1) return 'just now';
    if (m < 60) return `${m} min ago`;
    const h = Math.round(m / 60);
    if (h < 48) return `${h} h ago`;
    return `${Math.round(h / 24)} d ago`;
};

export const fmtNum = (v: number | null | undefined, digits = 1): string =>
    v === null || v === undefined || !Number.isFinite(v) ? '–' : v.toFixed(digits);

export const fmtPct = (v: number | null | undefined): string =>
    v === null || v === undefined || !Number.isFinite(v) ? '–' : `${Math.round(v * 100)}%`;

export const fmtInt = (v: number | null | undefined): string =>
    v === null || v === undefined || !Number.isFinite(v) ? '–' : String(Math.round(v));

/** "in 12 min" / "3 min ago" / "" */
export const fmtUntil = (iso: string | null | undefined): string => {
    if (!iso) return '';
    const diff = new Date(iso).getTime() - Date.now();
    const m = Math.round(diff / 60_000);
    if (Math.abs(m) < 1) return 'now';
    if (m > 0) return m < 90 ? `in ${m} min` : `in ${Math.round(m / 60)} h`;
    return -m < 90 ? `${-m} min ago` : `${Math.round(-m / 60)} h ago`;
};
