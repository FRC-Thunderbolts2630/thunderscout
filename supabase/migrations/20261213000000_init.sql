-- ThunderScout initial schema. Lives in the same Supabase project as ThunderPick,
-- so the picklists table is created only if it does not exist (identical DDL).
-- Every table has Row Level Security on with no policies: only the service role
-- (used by the Next.js API routes) can read or write.

-- ---------------------------------------------------------------- picklists (ThunderPick)
create table if not exists public.picklists (
    id uuid primary key default gen_random_uuid(),
    name text not null check (char_length(name) between 1 and 200),
    data jsonb not null default '[]'::jsonb,
    fields jsonb not null default '[]'::jsonb,
    sort_order text not null default 'Picklist Order',
    sort_direction text not null default 'asc' check (sort_direction in ('asc', 'desc')),
    computed_columns jsonb not null default '[]'::jsonb,
    version integer not null default 1,
    team_count integer generated always as (jsonb_array_length(data)) stored,
    field_count integer generated always as (jsonb_array_length(fields)) stored,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);
create unique index if not exists picklists_name_unique on public.picklists (lower(name));
create index if not exists picklists_updated_at_idx on public.picklists (updated_at desc);
alter table public.picklists enable row level security;

-- ---------------------------------------------------------------- events
create table if not exists public.events (
    id bigint generated always as identity primary key,
    key text not null unique,
    name text not null,
    year integer not null,
    start_date date,
    end_date date,
    timezone text,
    source text not null default 'tba' check (source in ('tba', 'manual')),
    is_demo boolean not null default false,
    demo_now_ordinal integer,
    source_event_key text,
    tba_synced_at timestamptz,
    statbotics_synced_at timestamptz,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);
alter table public.events enable row level security;

-- ---------------------------------------------------------------- teams
create table if not exists public.teams (
    number integer primary key,
    name text,
    nickname text,
    city text,
    country text,
    updated_at timestamptz not null default now()
);
alter table public.teams enable row level security;

create table if not exists public.event_teams (
    event_id bigint not null references public.events(id) on delete cascade,
    team_number integer not null references public.teams(number),
    primary key (event_id, team_number)
);
create index if not exists event_teams_team_idx on public.event_teams (team_number);
alter table public.event_teams enable row level security;

-- ---------------------------------------------------------------- matches
create table if not exists public.matches (
    id bigint generated always as identity primary key,
    event_id bigint not null references public.events(id) on delete cascade,
    key text not null unique,
    comp_level text not null check (comp_level in ('qm', 'ef', 'qf', 'sf', 'f')),
    set_number integer not null default 1,
    match_number integer not null,
    ordinal integer not null,
    scheduled_time timestamptz,
    predicted_time timestamptz,
    actual_time timestamptz,
    red_teams integer[] not null default '{}',
    blue_teams integer[] not null default '{}',
    red_score integer,
    blue_score integer,
    winning_alliance text,
    score_breakdown jsonb,
    videos jsonb,
    is_stale boolean not null default false,
    tba_updated_at timestamptz,
    updated_at timestamptz not null default now()
);
create index if not exists matches_event_ordinal_idx on public.matches (event_id, ordinal);
create index if not exists matches_red_teams_idx on public.matches using gin (red_teams);
create index if not exists matches_blue_teams_idx on public.matches using gin (blue_teams);
alter table public.matches enable row level security;

-- ---------------------------------------------------------------- scouters & devices
create table if not exists public.scouters (
    id bigint generated always as identity primary key,
    name text not null check (char_length(name) between 2 and 40),
    active boolean not null default true,
    present boolean not null default true,
    is_admin boolean not null default false,
    created_at timestamptz not null default now(),
    last_seen_at timestamptz
);
create unique index if not exists scouters_name_unique on public.scouters (lower(name));
alter table public.scouters enable row level security;

create table if not exists public.devices (
    id uuid primary key,
    scouter_id bigint references public.scouters(id) on delete set null,
    user_agent text,
    last_seen_at timestamptz not null default now()
);
create index if not exists devices_scouter_idx on public.devices (scouter_id);
alter table public.devices enable row level security;

-- ---------------------------------------------------------------- assignments
create table if not exists public.scouting_assignments (
    id bigint generated always as identity primary key,
    event_id bigint not null references public.events(id) on delete cascade,
    match_id bigint not null references public.matches(id) on delete cascade,
    station text not null check (station in ('red1', 'red2', 'red3', 'blue1', 'blue2', 'blue3')),
    scouter_id bigint not null references public.scouters(id) on delete cascade,
    block integer,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    unique (match_id, station)
);
create index if not exists assignments_event_scouter_idx on public.scouting_assignments (event_id, scouter_id);
alter table public.scouting_assignments enable row level security;

-- ---------------------------------------------------------------- match reports
create table if not exists public.match_reports (
    id uuid primary key,
    event_id bigint not null references public.events(id) on delete cascade,
    match_key text not null,
    match_id bigint references public.matches(id) on delete set null,
    team_number integer not null,
    alliance text not null check (alliance in ('red', 'blue')),
    station text not null check (station in ('red1', 'red2', 'red3', 'blue1', 'blue2', 'blue3')),
    scouter_id bigint not null references public.scouters(id),
    scouter_name text not null,
    device_id uuid,
    game_year integer not null,
    form_version text not null,
    data jsonb not null check (jsonb_typeof(data) = 'object'),
    derived jsonb not null default '{}'::jsonb,
    status text not null default 'submitted' check (status in ('submitted', 'flagged', 'void')),
    flag_reason text,
    flags text[] not null default '{}',
    source text not null default 'device' check (source in ('device', 'qr', 'simulated')),
    version integer not null default 1,
    client_created_at timestamptz,
    client_submitted_at timestamptz,
    received_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);
create index if not exists match_reports_event_team_idx on public.match_reports (event_id, team_number);
create index if not exists match_reports_event_match_idx on public.match_reports (event_id, match_key);
create index if not exists match_reports_scouter_idx on public.match_reports (scouter_id);
create index if not exists match_reports_event_status_idx on public.match_reports (event_id, status);
alter table public.match_reports enable row level security;

-- ---------------------------------------------------------------- pit reports
create table if not exists public.pit_reports (
    id uuid primary key,
    event_id bigint not null references public.events(id) on delete cascade,
    team_number integer not null,
    scouter_id bigint not null references public.scouters(id),
    scouter_name text not null,
    game_year integer not null,
    form_version text not null,
    data jsonb not null check (jsonb_typeof(data) = 'object'),
    photos text[] not null default '{}',
    source text not null default 'device' check (source in ('device', 'qr', 'simulated')),
    version integer not null default 1,
    client_created_at timestamptz,
    client_submitted_at timestamptz,
    received_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    unique (event_id, team_number)
);
alter table public.pit_reports enable row level security;

-- ---------------------------------------------------------------- external stats, sync log, settings
create table if not exists public.external_team_stats (
    event_id bigint not null references public.events(id) on delete cascade,
    team_number integer not null,
    source text not null check (source in ('tba_rankings', 'tba_oprs', 'tba_coprs', 'statbotics')),
    data jsonb not null default '{}'::jsonb,
    fetched_at timestamptz not null default now(),
    primary key (event_id, team_number, source)
);
alter table public.external_team_stats enable row level security;

create table if not exists public.sync_log (
    id bigint generated always as identity primary key,
    kind text not null,
    event_id bigint references public.events(id) on delete cascade,
    status text not null check (status in ('ok', 'error')),
    message text,
    rows integer,
    started_at timestamptz not null default now(),
    finished_at timestamptz
);
create index if not exists sync_log_event_idx on public.sync_log (event_id, started_at desc);
alter table public.sync_log enable row level security;

create table if not exists public.settings (
    key text primary key,
    value jsonb not null,
    updated_at timestamptz not null default now()
);
alter table public.settings enable row level security;

-- ---------------------------------------------------------------- storage
insert into storage.buckets (id, name, public)
values ('pit-photos', 'pit-photos', false)
on conflict (id) do nothing;
