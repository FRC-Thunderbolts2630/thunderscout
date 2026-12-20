-- Pit photos now upload on their own, after their report, and attach themselves to the team's pit report.
-- The append is one statement so two phones adding photos for the same team cannot overwrite each other.
-- Returns false when the team has no pit report yet (the phone keeps the photo and tries again).
create or replace function public.append_pit_photo(p_event_id bigint, p_team_number integer, p_path text)
returns boolean
language plpgsql
set search_path = ''
as $$
begin
    update public.pit_reports
       set photos = case when p_path = any(photos) then photos else array_append(photos, p_path) end
     where event_id = p_event_id and team_number = p_team_number;
    return found;
end;
$$;

-- Server-only, like the tables: the app calls it with the service-role key.
revoke execute on function public.append_pit_photo(bigint, integer, text) from public, anon, authenticated;
grant execute on function public.append_pit_photo(bigint, integer, text) to service_role;
