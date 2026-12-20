-- Picklists live in ThunderScout now (the /picklist tab replaces the standalone ThunderPick app).
-- A picklist stores decisions only: team order, picked / blacklisted, notes and formulas. Team numbers
-- come live from ThunderScout's own analytics, so nothing here goes stale. One event, many lists.
-- ThunderPick's old `picklists` table is left alone until the new tab is verified, then dropped.
create table if not exists public.event_picklists (
    id uuid primary key default gen_random_uuid(),
    event_id bigint not null references public.events(id) on delete cascade,
    name text not null check (char_length(name) between 1 and 200),
    -- [{ teamNumber, picklistOrder, _prevPicklistOrder?, <note column key>: text }]
    entries jsonb not null default '[]' check (jsonb_typeof(entries) = 'array'),
    -- [{ name, formula, type: numeric | boolean | text, isBlacklist? }]
    computed_columns jsonb not null default '[]' check (jsonb_typeof(computed_columns) = 'array'),
    sort_order text not null default 'Picklist Order',
    sort_direction text not null default 'asc' check (sort_direction in ('asc', 'desc')),
    -- Optimistic concurrency: a save names the version it started from.
    version integer not null default 1,
    team_count integer generated always as (jsonb_array_length(entries)) stored,
    created_by bigint references public.scouters(id) on delete set null,
    updated_by bigint references public.scouters(id) on delete set null,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);
create unique index if not exists event_picklists_name_unique on public.event_picklists (event_id, lower(name));
create index if not exists event_picklists_event_updated_idx on public.event_picklists (event_id, updated_at desc);
alter table public.event_picklists enable row level security;
