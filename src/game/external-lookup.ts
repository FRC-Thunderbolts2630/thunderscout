import type { ExternalKeyMap, ExternalStats } from './types';

/** Read `a.b.c` from a nested object. */
export function getPath(obj: unknown, path: string): unknown {
    let cur: unknown = obj;
    for (const part of path.split('.')) {
        if (cur === null || typeof cur !== 'object') return undefined;
        cur = (cur as Record<string, unknown>)[part];
    }
    return cur;
}

/** First numeric candidate present, else undefined. */
export function readExternal(ext: ExternalStats, spec: ExternalKeyMap[string]): number | undefined {
    const src = ext[spec.source];
    if (!src) return undefined;
    for (const c of spec.candidates) {
        const v = getPath(src, c);
        if (typeof v === 'number' && Number.isFinite(v)) return v;
        if (typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v))) return Number(v);
    }
    return undefined;
}

/** Which external keys resolve for at least one team (the export page shows the rest as unmapped). */
export function unmappedExternalKeys(map: ExternalKeyMap, samples: ExternalStats[]): string[] {
    return Object.entries(map)
        .filter(([, spec]) => !samples.some(s => readExternal(s, spec) !== undefined))
        .map(([key]) => key);
}
