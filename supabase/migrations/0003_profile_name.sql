-- Lets a signed-in user rename themselves. Trip travellers carry a copy of the name in
-- trip_members.label (only a trip's owner may edit that table), so renaming goes through
-- this function, which also refreshes the caller's own traveller labels.
create or replace function public.update_my_profile(p_display_name text) returns text
language plpgsql security definer set search_path = public as $$
declare
  v_name text := btrim(coalesce(p_display_name, ''));
begin
  if auth.uid() is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  if char_length(v_name) < 1 or char_length(v_name) > 60 then
    raise exception 'name must be 1 to 60 characters';
  end if;
  update public.profiles set display_name = v_name where id = auth.uid();
  update public.trip_members set label = v_name where user_id = auth.uid();
  return v_name;
end $$;

revoke execute on function public.update_my_profile(text) from public, anon;
grant execute on function public.update_my_profile(text) to authenticated;

-- Repair: any account without a profile row (e.g. created before the signup trigger existed).
insert into public.profiles (id, email, display_name)
select u.id, u.email, coalesce(u.raw_user_meta_data ->> 'display_name', split_part(u.email, '@', 1))
from auth.users u
on conflict (id) do nothing;
