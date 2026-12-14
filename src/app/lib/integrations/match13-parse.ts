/*
 * match13 (https://www.match13.com) has no public API: its backend is a private
 * Convex deployment. Each event page is server-rendered by TanStack Start and
 * embeds the event's data as a seroval script, with tables shaped
 * `name:$R[n]={cols:$R[m]=[...],rows:$R[k]=[[...],...]}`. This file reads the
 * small JS-literal subset seroval emits for those tables; it throws when the
 * page no longer looks like that, so a sync reports "format changed" instead
 * of storing garbage.
 *
 * Pure (no fetch, no server-only) so it can be unit-tested against a saved page.
 */

export class Match13FormatError extends Error {
    constructor(message: string) { super(`match13 page format changed: ${message}`); }
}

type Value = unknown;

class Reader {
    private refs = new Map<number, Value>();
    constructor(private s: string, public i: number) {}

    private peek(n = 0) { return this.s[this.i + n]; }
    private fail(what: string): never { throw new Match13FormatError(`${what} at ${this.i} near "${this.s.slice(this.i, this.i + 40)}"`); }
    private eat(lit: string) { if (!this.s.startsWith(lit, this.i)) this.fail(`expected "${lit}"`); this.i += lit.length; }

    value(): Value {
        const c = this.peek();
        if (c === '$' && this.s.startsWith('$R[', this.i)) {
            this.i += 3;
            const end = this.s.indexOf(']', this.i);
            const id = Number(this.s.slice(this.i, end));
            if (!Number.isInteger(id)) this.fail('bad $R index');
            this.i = end + 1;
            if (this.peek() === '=') { this.i++; const v = this.value(); this.refs.set(id, v); return v; }
            return this.refs.get(id);
        }
        if (c === '[') return this.array();
        if (c === '{') return this.object();
        if (c === '"' || c === "'") return this.string();
        if (c === '!') { const b = this.peek(1); this.i += 2; if (b === '0') return true; if (b === '1') return false; this.fail('bad boolean'); }
        for (const [lit, v] of [['null', null], ['void 0', undefined], ['undefined', undefined], ['NaN', NaN], ['Infinity', Infinity], ['-Infinity', -Infinity]] as const) {
            if (this.s.startsWith(lit, this.i)) { this.i += lit.length; return v; }
        }
        const m = /^-?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/i.exec(this.s.slice(this.i, this.i + 40));
        if (m) { this.i += m[0].length; return Number(m[0]); }
        this.fail('unexpected value');
    }

    private array(): Value[] {
        this.eat('[');
        const out: Value[] = [];
        while (this.peek() !== ']') {
            if (this.peek() === ',') { this.i++; out.push(undefined); continue; } // hole
            out.push(this.value());
            if (this.peek() === ',') this.i++;
            else if (this.peek() !== ']') this.fail('expected , or ]');
        }
        this.i++;
        return out;
    }

    private object(): Record<string, Value> {
        this.eat('{');
        const out: Record<string, Value> = {};
        while (this.peek() !== '}') {
            let key: string;
            if (this.peek() === '"' || this.peek() === "'") key = this.string();
            else {
                const m = /^[A-Za-z_$][\w$]*/.exec(this.s.slice(this.i, this.i + 200));
                if (!m) this.fail('bad object key');
                key = m[0]; this.i += key.length;
            }
            this.eat(':');
            out[key] = this.value();
            if (this.peek() === ',') this.i++;
            else if (this.peek() !== '}') this.fail('expected , or }');
        }
        this.i++;
        return out;
    }

    private string(): string {
        const q = this.peek(); this.i++;
        let out = '';
        for (;;) {
            const c = this.s[this.i++];
            if (c === undefined) this.fail('unterminated string');
            if (c === q) return out;
            if (c !== '\\') { out += c; continue; }
            const e = this.s[this.i++];
            if (e === 'x') { out += String.fromCharCode(parseInt(this.s.slice(this.i, this.i + 2), 16)); this.i += 2; }
            else if (e === 'u') { out += String.fromCharCode(parseInt(this.s.slice(this.i, this.i + 4), 16)); this.i += 4; }
            else out += ({ n: '\n', r: '\r', t: '\t', b: '\b', f: '\f', v: '\v', '0': '\0' } as Record<string, string>)[e] ?? e;
        }
    }
}

/** Set `a.b.c` on a nested object. */
function setPath(obj: Record<string, unknown>, path: string, v: unknown) {
    const parts = path.split('.');
    let cur = obj;
    for (const p of parts.slice(0, -1)) cur = (cur[p] ??= {}) as Record<string, unknown>;
    cur[parts[parts.length - 1]] = v;
}

/** The rows of table `name` as objects; dotted column names become nested keys. Undefined when the page has no such table. */
export function readTable(html: string, name: string): Record<string, unknown>[] | undefined {
    const at = html.indexOf(`${name}:$R[`);
    if (at < 0) return undefined;
    const t = new Reader(html, at + name.length + 1).value() as { cols?: unknown; rows?: unknown } | undefined;
    if (!t || !Array.isArray(t.cols) || !Array.isArray(t.rows)) throw new Match13FormatError(`table ${name} has no cols/rows`);
    const cols = t.cols as string[];
    return (t.rows as unknown[][]).map(row => {
        const o: Record<string, unknown> = {};
        cols.forEach((c, i) => { if (row[i] !== undefined && row[i] !== '') setPath(o, c, row[i]); });
        return o;
    });
}

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/**
 * Per-team match13 stats for one event page.
 *
 * `xp` is the event xP match13 shows on the team page (`xpEnd`: the rating after
 * the team's latest match, equal to xAuto + xTele + xEnd). `season_xp` is the team's
 * current season-wide xP, useful before an event has played any matches.
 */
export function parseEventPage(html: string): Record<number, Record<string, unknown>> {
    const teamEvents = readTable(html, 'teamEvents');
    if (!teamEvents) throw new Match13FormatError('no teamEvents table (is the event on match13?)');
    const season = new Map((readTable(html, 'seasonRatings') ?? []).map(r => [r.teamNumber as number, r]));
    const out: Record<number, Record<string, unknown>> = {};
    for (const te of teamEvents) {
        const team = num(te.teamNumber);
        if (team === null) continue;
        const s = season.get(team);
        out[team] = {
            ...te,
            xp: num(te.xpEnd) ?? num(te.xpMean),
            xp_auto: num(te.xAuto),
            xp_teleop: num(te.xTele),
            xp_endgame: num(te.xEnd),
            xp_mean: num(te.xpMean),
            xp_start: num(te.xpStart),
            season_xp: num(s?.xp),
            season_xp_auto: num(s?.xAuto),
            season_xp_teleop: num(s?.xTele),
            season_xp_endgame: num(s?.xEnd),
        };
    }
    return out;
}
