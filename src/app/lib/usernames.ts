/*
 * Usernames: what a scouter types to sign in. Lowercase letters, digits, dots, dashes and
 * underscores (the same rule as the API schema), at most 32 characters. Pure, used by the
 * add-user dialogs and the server.
 */
export const MAX_USERNAME = 32;

/** "Noa Levi" → "noa.levi"; accents are dropped to plain letters; empty names become "user". */
export function slugUsername(name: string): string {
    const base = name.normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
        .trim().toLowerCase().replace(/\s+/g, '.').replace(/[^a-z0-9._-]/g, '').replace(/^\.+|\.+$/g, '');
    return (base || 'user').slice(0, MAX_USERNAME).replace(/\.+$/g, '') || 'user';
}

/** A free username for `name`: the slug, or slug.2, slug.3 … when taken (case-insensitive). */
export function suggestUsername(name: string, taken: Set<string>): string {
    const base = slugUsername(name);
    const lower = new Set([...taken].map(u => u.toLowerCase()));
    const isFree = (u: string) => !lower.has(u.toLowerCase());
    if (isFree(base)) return base;
    for (let i = 2; i < 1000; i++) {
        const suffix = `.${i}`;
        const u = base.slice(0, MAX_USERNAME - suffix.length) + suffix;
        if (isFree(u)) return u;
    }
    return base;
}

/** Usernames for a pasted list: one per line, blanks ignored, each unique against `taken` and the list itself. */
export function planUsernames(lines: string[], taken: Set<string>): { name: string; username: string }[] {
    const used = new Set([...taken].map(u => u.toLowerCase()));
    const out: { name: string; username: string }[] = [];
    for (const raw of lines) {
        const name = raw.replace(/\s+/g, ' ').trim();
        if (!name) continue;
        const username = suggestUsername(name, used);
        used.add(username);
        out.push({ name, username });
    }
    return out;
}
