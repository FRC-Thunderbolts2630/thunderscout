-- The standalone ThunderPick app is retired: picklists live in ThunderScout's /picklist tab
-- (table event_picklists, numbers from analytics). Its old table goes. The one list it held
-- ("offseason2026", 36 teams) was backed up outside the repo before this ran.
drop table if exists public.picklists;
