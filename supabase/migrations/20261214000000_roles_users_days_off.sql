-- Roles, personal PINs, per-day availability and locked (manual) assignments.

alter table public.scouters
    add column if not exists role text not null default 'scouter'
        check (role in ('scouter', 'super_scouter', 'lead', 'strategy', 'admin')),
    add column if not exists username text,
    add column if not exists pin_hash text,
    add column if not exists must_set_pin boolean not null default true,
    add column if not exists failed_attempts integer not null default 0,
    add column if not exists locked_until timestamptz;

update public.scouters set role = 'admin' where is_admin and role = 'scouter';

-- Username from the display name: lowercase, spaces to dots, safe characters only; the id breaks ties.
with base as (
    select id, nullif(regexp_replace(regexp_replace(lower(trim(name)), '\s+', '.', 'g'), '[^a-z0-9._-]', '', 'g'), '') as u
    from public.scouters where username is null
), ranked as (
    select id, coalesce(u, 'user') as u, row_number() over (partition by coalesce(u, 'user') order by id) as n from base
)
update public.scouters s set username = case when r.n = 1 then r.u else r.u || '.' || s.id end
from ranked r where r.id = s.id;

alter table public.scouters alter column username set not null;
create unique index if not exists scouters_username_unique on public.scouters (lower(username));

-- Days a scouter is NOT at the event. No rows = available every day.
create table if not exists public.scouter_days_off (
    event_id bigint not null references public.events(id) on delete cascade,
    scouter_id bigint not null references public.scouters(id) on delete cascade,
    day date not null,
    primary key (event_id, scouter_id, day)
);
create index if not exists scouter_days_off_scouter_idx on public.scouter_days_off (scouter_id);
alter table public.scouter_days_off enable row level security;

-- Manual edits by a lead survive automatic rebalancing.
alter table public.scouting_assignments add column if not exists locked boolean not null default false;
