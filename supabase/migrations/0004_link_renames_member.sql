-- Linking an account to a placeholder traveller (e.g. "Traveler 2") now also renames the
-- traveller to that person's profile name. Once linked, trip_members.user_id makes the trip
-- visible to them through is_trip_member() / the existing row-level security policies.
create or replace function public.link_member_by_email(p_member uuid, p_email text) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_trip uuid;
  v_user uuid;
  v_name text;
begin
  select trip_id into v_trip from public.trip_members where id = p_member;
  if v_trip is null or not public.is_trip_owner(v_trip) then
    raise exception 'only the trip owner can link members' using errcode = '42501';
  end if;
  select id, coalesce(nullif(btrim(display_name), ''), split_part(email, '@', 1))
    into v_user, v_name
  from public.profiles where lower(email) = lower(btrim(p_email));
  if v_user is null then
    raise exception 'no account with that email; ask them to sign up first';
  end if;
  if exists (select 1 from public.trip_members where trip_id = v_trip and user_id = v_user) then
    raise exception 'that person is already on this trip';
  end if;
  update public.trip_members set user_id = v_user, label = v_name
  where id = p_member and user_id is null;
  if not found then
    raise exception 'that traveller is already linked to an account';
  end if;
  return v_user;
end $$;
