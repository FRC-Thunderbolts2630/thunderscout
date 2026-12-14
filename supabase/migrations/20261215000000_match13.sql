-- match13 xP (expected points) per team, synced from the match13 event page.
alter table public.external_team_stats drop constraint if exists external_team_stats_source_check;
alter table public.external_team_stats add constraint external_team_stats_source_check
    check (source in ('tba_rankings', 'tba_oprs', 'tba_coprs', 'statbotics', 'match13'));

alter table public.events add column if not exists match13_synced_at timestamptz;
