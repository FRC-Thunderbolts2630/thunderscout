#!/usr/bin/env node
/*
 * Checks that a Supabase project has every table, column and storage bucket the backend needs.
 *
 *   pnpm db:check                          # the project in .env.local (local stack)
 *   pnpm db:check --env .env.prod.local    # production, before a deploy
 *   pnpm db:check --write                  # after adding a migration: record the local schema as the expectation
 *
 * The expectation lives in supabase/expected-schema.json. Read-only except for --write, which only
 * rewrites that file. Uses the service-role key from the env file; nothing is printed from it.
 */
import { readFileSync, writeFileSync } from 'node:fs';

const args = process.argv.slice(2);
const envFile = args.includes('--env') ? args[args.indexOf('--env') + 1] : '.env.local';
const write = args.includes('--write');
const EXPECTED = new URL('../supabase/expected-schema.json', import.meta.url);
// The old standalone ThunderPick app's table: not ThunderScout's (picklists live in event_picklists); dropped once retired.
const IGNORED_TABLES = new Set(['picklists']);

const env = Object.fromEntries(
    readFileSync(envFile, 'utf8').split('\n').map(l => l.match(/^([A-Z_]+)=(.*)$/)).filter(Boolean).map(m => [m[1], m[2].replace(/^["']|["']$/g, '')]),
);
const url = env.SUPABASE_URL?.replace(/\/$/, '');
const key = env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) { console.error(`${envFile}: SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required.`); process.exit(2); }
const headers = { apikey: key, Authorization: `Bearer ${key}` };
const host = new URL(url).host.replace(/^([^.]{4})[^.]*/, '$1…');

async function liveSchema() {
    const res = await fetch(`${url}/rest/v1/`, { headers });
    if (!res.ok) throw new Error(`Could not read the schema from ${host}: HTTP ${res.status}`);
    const spec = await res.json();
    const tables = {};
    for (const [name, def] of Object.entries(spec.definitions ?? {})) {
        if (!IGNORED_TABLES.has(name)) tables[name] = Object.keys(def.properties ?? {}).sort();
    }
    return tables;
}

async function liveBuckets() {
    const res = await fetch(`${url}/storage/v1/bucket`, { headers });
    if (!res.ok) throw new Error(`Could not list storage buckets on ${host}: HTTP ${res.status}`);
    return (await res.json()).map(b => ({ id: b.id, public: !!b.public })).sort((a, b) => a.id.localeCompare(b.id));
}

const [tables, buckets] = await Promise.all([liveSchema(), liveBuckets()]);

if (write) {
    const sorted = Object.fromEntries(Object.keys(tables).sort().map(t => [t, tables[t]]));
    writeFileSync(EXPECTED, JSON.stringify({ tables: sorted, buckets }, null, 2) + '\n');
    console.log(`Recorded ${Object.keys(sorted).length} tables and ${buckets.length} bucket(s) from ${host}.`);
    process.exit(0);
}

const expected = JSON.parse(readFileSync(EXPECTED, 'utf8'));
let failed = 0;
console.log(`Checking ${host} (${envFile})`);
for (const [table, columns] of Object.entries(expected.tables)) {
    const live = tables[table];
    if (!live) { console.log(`  FAIL  ${table}: table is missing`); failed++; continue; }
    const missing = columns.filter(c => !live.includes(c));
    if (missing.length) { console.log(`  FAIL  ${table}: missing column(s) ${missing.join(', ')}`); failed++; continue; }
    // A real query proves the server key can read the table, not just that it is described.
    const res = await fetch(`${url}/rest/v1/${table}?select=${columns.join(',')}&limit=0`, { headers });
    if (!res.ok) { console.log(`  FAIL  ${table}: select returned HTTP ${res.status}`); failed++; continue; }
    console.log(`  ok    ${table} (${columns.length} columns)`);
}
for (const b of expected.buckets) {
    const live = buckets.find(x => x.id === b.id);
    if (!live) { console.log(`  FAIL  bucket ${b.id}: missing`); failed++; }
    else if (live.public !== b.public) { console.log(`  FAIL  bucket ${b.id}: should be ${b.public ? 'public' : 'private'}`); failed++; }
    else console.log(`  ok    bucket ${b.id} (${b.public ? 'public' : 'private'})`);
}
console.log(failed ? `${failed} problem(s). Run pnpm db:push against this project, then check again.` : 'All tables, columns and buckets are in place.');
process.exit(failed ? 1 : 0);
