-- Default is "every scouter scouts every day": instead of a roster the lead fills in, keep only the
-- scouters the lead took off an event. Days off per scouter stay in scouter_days_off.
-- event_roster was never deployed beyond local stacks; its rows meant the opposite, so they are dropped.
alter table if exists public.event_roster rename to event_excluded_scouts;
delete from public.event_excluded_scouts;
alter index if exists public.event_roster_scouter_idx rename to event_excluded_scouts_scouter_idx;
alter table public.event_excluded_scouts enable row level security;
