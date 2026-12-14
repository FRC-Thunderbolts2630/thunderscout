-- Who scouts a given event (the lead picks them on the Assignments page) and when the lead created the
-- assignments: automatic rebuilds only run after that. Days off per scouter stay in scouter_days_off.
create table if not exists public.event_roster (
    event_id bigint not null references public.events(id) on delete cascade,
    scouter_id bigint not null references public.scouters(id) on delete cascade,
    created_at timestamptz not null default now(),
    primary key (event_id, scouter_id)
);
create index if not exists event_roster_scouter_idx on public.event_roster (scouter_id);
alter table public.event_roster enable row level security;

alter table public.events add column if not exists assignments_created_at timestamptz;
