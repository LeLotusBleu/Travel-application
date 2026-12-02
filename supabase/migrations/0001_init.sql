-- Travel planner schema. Run in the Supabase SQL editor (or `supabase db push`).
-- Logins use Supabase Auth (auth.users); no passwords are stored here.
-- Every policy goes through SECURITY DEFINER helpers so that policies never
-- query a table whose own policy queries them back (infinite recursion).

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------- profiles
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  display_name text,
  created_at timestamptz not null default now()
);

create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, display_name)
  values (new.id, new.email, coalesce(new.raw_user_meta_data ->> 'display_name', split_part(new.email, '@', 1)))
  on conflict (id) do nothing;
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ------------------------------------------------------------------- trips
create table public.trips (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id),
  name text not null,
  start_date date,
  end_date date,
  base_currency text not null default 'SGD',
  timezone text not null default 'Asia/Tokyo',
  fx jsonb,                      -- e.g. {"from":"JPY","to":"SGD","rate":0.00803,"asOf":"2026-12-02"}
  source jsonb,                  -- the original imported JSON, kept for reference
  created_at timestamptz not null default now()
);

-- Members are separate from users so a traveler can exist (and have expenses)
-- before they sign up. user_id is filled when they are linked to an account.
create table public.trip_members (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips (id) on delete cascade,
  user_id uuid references public.profiles (id),
  label text not null,
  role text not null default 'member' check (role in ('owner', 'member')),
  created_at timestamptz not null default now(),
  unique (trip_id, user_id)
);
create index on public.trip_members (user_id);

create function public.is_trip_member(tid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.trip_members where trip_id = tid and user_id = auth.uid());
$$;

create function public.is_trip_owner(tid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.trips where id = tid and owner_id = auth.uid());
$$;

create function public.shares_trip_with(uid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.trip_members a
    join public.trip_members b on a.trip_id = b.trip_id
    where a.user_id = auth.uid() and b.user_id = uid
  );
$$;

-- The owner becomes the first member automatically.
create function public.add_owner_as_member() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.trip_members (trip_id, user_id, label, role)
  select new.id, new.owner_id, coalesce(p.display_name, p.email, 'Owner'), 'owner'
  from public.profiles p where p.id = new.owner_id;
  return new;
end $$;

create trigger on_trip_created after insert on public.trips
  for each row execute function public.add_owner_as_member();

-- ------------------------------------------------------- places / itinerary
create table public.places (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips (id) on delete cascade,
  key text,                                   -- id from the imported JSON (null for places added in the app)
  kind text not null default 'site' check (kind in ('hub', 'hotel', 'site', 'restaurant')),
  name text not null,
  category text,
  address text,
  lat double precision check (lat is null or lat between -90 and 90),
  lng double precision check (lng is null or lng between -180 and 180),
  coords_approx boolean not null default false,
  needs_geocoding boolean not null default false,
  duration_min integer,
  notes text,
  meta jsonb not null default '{}'::jsonb,    -- hotel dates/costs, closed days, etc.
  created_at timestamptz not null default now(),
  unique (trip_id, key)
);
create index on public.places (trip_id);

create table public.days (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips (id) on delete cascade,
  date date not null,
  title text,
  city text,
  notes text,
  position integer not null default 0,
  unique (trip_id, date)
);

create table public.stops (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips (id) on delete cascade,
  day_id uuid not null references public.days (id) on delete cascade,
  place_id uuid not null references public.places (id) on delete restrict,
  position integer not null default 0,
  planned_start timestamptz,
  fixed boolean not null default false,
  optional boolean not null default false,
  note text,
  travel jsonb                                 -- how to get here from the previous stop
);
create index on public.stops (day_id, position);

-- ----------------------------------------------------------------- finances
create table public.budget_items (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips (id) on delete cascade,
  label text not null,
  category text not null default 'other',
  amount_base numeric(12, 2),                 -- planned amount in the trip's base currency; null = unknown
  original_amount numeric(12, 2),
  original_currency text,
  estimated boolean not null default true
);

create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips (id) on delete cascade,
  place_id uuid references public.places (id) on delete set null,
  kind text not null default 'expense' check (kind in ('expense', 'settlement')),
  description text not null,
  category text not null default 'other'
    check (category in ('food', 'shopping', 'transport', 'accommodation', 'activity', 'flights', 'other')),
  amount numeric(12, 2) not null check (amount > 0),         -- in the currency it was paid in
  currency text not null,
  fx_rate numeric(18, 8) not null default 1 check (fx_rate > 0),  -- 1 unit of currency = fx_rate base currency
  amount_base numeric(12, 2) not null check (amount_base > 0),
  paid_by uuid not null references public.trip_members (id),
  incurred_on date not null default current_date,
  created_by uuid references public.profiles (id) default auth.uid(),
  created_at timestamptz not null default now()
);
create index on public.transactions (trip_id, incurred_on);
create index on public.transactions (place_id);

create table public.transaction_splits (
  transaction_id uuid not null references public.transactions (id) on delete cascade,
  trip_id uuid not null references public.trips (id) on delete cascade,
  member_id uuid not null references public.trip_members (id),
  share_base numeric(12, 2) not null check (share_base >= 0),
  primary key (transaction_id, member_id)
);

-- --------------------------------------------------- Navitime cache + quota
create table public.route_cache (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips (id) on delete cascade,
  cache_key text not null,                    -- start|goal|rounded time|options
  response jsonb not null,
  fetched_at timestamptz not null default now(),
  unique (trip_id, cache_key)
);

create table public.api_calls (
  id bigint generated always as identity primary key,
  trip_id uuid references public.trips (id) on delete set null,
  user_id uuid references public.profiles (id) default auth.uid(),
  endpoint text not null,
  status integer,
  created_at timestamptz not null default now()
);

-- The API key's monthly quota is shared by every trip, so count across all users.
create function public.api_calls_this_month() returns integer
language sql stable security definer set search_path = public as $$
  select count(*)::integer from public.api_calls
  where created_at >= date_trunc('month', now());
$$;

-- --------------------------------------------------------------------- RLS
alter table public.profiles enable row level security;
alter table public.trips enable row level security;
alter table public.trip_members enable row level security;
alter table public.places enable row level security;
alter table public.days enable row level security;
alter table public.stops enable row level security;
alter table public.budget_items enable row level security;
alter table public.transactions enable row level security;
alter table public.transaction_splits enable row level security;
alter table public.route_cache enable row level security;
alter table public.api_calls enable row level security;

create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid() or public.shares_trip_with(id));
create policy profiles_update on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

create policy trips_select on public.trips for select to authenticated
  using (owner_id = auth.uid() or public.is_trip_member(id));
create policy trips_insert on public.trips for insert to authenticated
  with check (owner_id = auth.uid());
create policy trips_update on public.trips for update to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy trips_delete on public.trips for delete to authenticated
  using (owner_id = auth.uid());

create policy members_select on public.trip_members for select to authenticated
  using (public.is_trip_member(trip_id));
create policy members_insert on public.trip_members for insert to authenticated
  with check (public.is_trip_owner(trip_id));
create policy members_update on public.trip_members for update to authenticated
  using (public.is_trip_owner(trip_id)) with check (public.is_trip_owner(trip_id));
create policy members_delete on public.trip_members for delete to authenticated
  using (public.is_trip_owner(trip_id) and role <> 'owner');

-- Trip content: any member can read and edit.
create policy places_all on public.places for all to authenticated
  using (public.is_trip_member(trip_id)) with check (public.is_trip_member(trip_id));
create policy days_all on public.days for all to authenticated
  using (public.is_trip_member(trip_id)) with check (public.is_trip_member(trip_id));
create policy stops_all on public.stops for all to authenticated
  using (public.is_trip_member(trip_id)) with check (public.is_trip_member(trip_id));
create policy budget_all on public.budget_items for all to authenticated
  using (public.is_trip_member(trip_id)) with check (public.is_trip_member(trip_id));
create policy route_cache_all on public.route_cache for all to authenticated
  using (public.is_trip_member(trip_id)) with check (public.is_trip_member(trip_id));

-- Transactions: read and delete by members; creation goes through add_transaction().
create policy transactions_select on public.transactions for select to authenticated
  using (public.is_trip_member(trip_id));
create policy transactions_delete on public.transactions for delete to authenticated
  using (public.is_trip_member(trip_id));
create policy splits_select on public.transaction_splits for select to authenticated
  using (public.is_trip_member(trip_id));

create policy api_calls_insert on public.api_calls for insert to authenticated
  with check (user_id = auth.uid());
create policy api_calls_select on public.api_calls for select to authenticated
  using (user_id = auth.uid());

-- ---------------------------------------------------------------- functions

-- Atomically records a transaction and its splits. The caller (the Node.js
-- backend) computes the split rounding; this function enforces the invariants.
create function public.add_transaction(
  p_trip uuid, p_place uuid, p_kind text, p_description text, p_category text,
  p_amount numeric, p_currency text, p_fx_rate numeric, p_amount_base numeric,
  p_paid_by uuid, p_incurred_on date, p_splits jsonb
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_id uuid;
  v_sum numeric;
  v_bad integer;
begin
  -- SECURITY DEFINER bypasses RLS (there is deliberately no insert policy on
  -- transactions), so every check the policies would do is repeated here.
  if auth.uid() is null or not public.is_trip_member(p_trip) then
    raise exception 'not a member of this trip' using errcode = '42501';
  end if;
  if not exists (select 1 from public.trip_members where id = p_paid_by and trip_id = p_trip) then
    raise exception 'payer is not a member of this trip';
  end if;
  if p_place is not null and not exists (select 1 from public.places where id = p_place and trip_id = p_trip) then
    raise exception 'place does not belong to this trip';
  end if;
  if jsonb_typeof(p_splits) <> 'array' or jsonb_array_length(p_splits) = 0 then
    raise exception 'at least one split is required';
  end if;

  select coalesce(sum((s ->> 'share')::numeric), 0) into v_sum from jsonb_array_elements(p_splits) s;
  if v_sum <> p_amount_base then
    raise exception 'splits (%) do not add up to the amount (%)', v_sum, p_amount_base;
  end if;

  select count(*) into v_bad from jsonb_array_elements(p_splits) s
  where not exists (
    select 1 from public.trip_members m
    where m.id = (s ->> 'member_id')::uuid and m.trip_id = p_trip
  );
  if v_bad > 0 then
    raise exception 'a split member is not part of this trip';
  end if;

  insert into public.transactions
    (trip_id, place_id, kind, description, category, amount, currency, fx_rate, amount_base, paid_by, incurred_on)
  values
    (p_trip, p_place, p_kind, p_description, p_category, p_amount, p_currency, p_fx_rate, p_amount_base, p_paid_by, p_incurred_on)
  returning id into v_id;

  insert into public.transaction_splits (transaction_id, trip_id, member_id, share_base)
  select v_id, p_trip, (s ->> 'member_id')::uuid, (s ->> 'share')::numeric
  from jsonb_array_elements(p_splits) s;

  return v_id;
end $$;

-- Links an existing account (by email) to a member slot such as the second traveler.
create function public.link_member_by_email(p_member uuid, p_email text) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_trip uuid;
  v_user uuid;
begin
  select trip_id into v_trip from public.trip_members where id = p_member;
  if v_trip is null or not public.is_trip_owner(v_trip) then
    raise exception 'only the trip owner can link members' using errcode = '42501';
  end if;
  select id into v_user from public.profiles where lower(email) = lower(p_email);
  if v_user is null then
    raise exception 'no account with that email; ask them to sign up first';
  end if;
  update public.trip_members set user_id = v_user where id = p_member and user_id is null;
  return v_user;
end $$;

-- Creates a whole trip from the normalised payload built by lib/import.
-- Atomic: any error rolls everything back.
create function public.import_trip(p_payload jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_trip uuid;
  v_place jsonb;
  v_day jsonb;
  v_stop jsonb;
  v_day_id uuid;
  v_place_id uuid;
  v_item jsonb;
  v_member jsonb;
  v_i integer := 0;
  v_members uuid[] := '{}';
  v_new_member uuid;
  v_tx jsonb;
  v_tx_id uuid;
  v_payer uuid;
begin
  if auth.uid() is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;

  insert into public.trips (owner_id, name, start_date, end_date, base_currency, timezone, fx, source)
  values (
    auth.uid(),
    p_payload #>> '{trip,name}',
    nullif(p_payload #>> '{trip,start_date}', '')::date,
    nullif(p_payload #>> '{trip,end_date}', '')::date,
    coalesce(p_payload #>> '{trip,base_currency}', 'SGD'),
    coalesce(p_payload #>> '{trip,timezone}', 'Asia/Tokyo'),
    p_payload #> '{trip,fx}',
    p_payload #> '{trip,source}'
  ) returning id into v_trip;

  -- The owner member is created by trigger; extra travelers become placeholders.
  -- v_members[1] = the importing user, v_members[2..] = placeholders, in file order.
  select id into v_new_member from public.trip_members where trip_id = v_trip and role = 'owner';
  v_members := array_append(v_members, v_new_member);
  for v_member in select * from jsonb_array_elements(coalesce(p_payload -> 'extra_members', '[]'::jsonb)) loop
    insert into public.trip_members (trip_id, user_id, label) values (v_trip, null, v_member ->> 'label')
    returning id into v_new_member;
    v_members := array_append(v_members, v_new_member);
  end loop;

  for v_place in select * from jsonb_array_elements(coalesce(p_payload -> 'places', '[]'::jsonb)) loop
    insert into public.places
      (trip_id, key, kind, name, category, address, lat, lng, coords_approx, needs_geocoding, duration_min, notes, meta)
    values (
      v_trip, v_place ->> 'key', v_place ->> 'kind', v_place ->> 'name', v_place ->> 'category', v_place ->> 'address',
      (v_place ->> 'lat')::double precision, (v_place ->> 'lng')::double precision,
      coalesce((v_place ->> 'coords_approx')::boolean, false), coalesce((v_place ->> 'needs_geocoding')::boolean, false),
      (v_place ->> 'duration_min')::integer, v_place ->> 'notes', coalesce(v_place -> 'meta', '{}'::jsonb)
    );
  end loop;

  for v_day in select * from jsonb_array_elements(coalesce(p_payload -> 'days', '[]'::jsonb)) loop
    insert into public.days (trip_id, date, title, city, notes, position)
    values (v_trip, (v_day ->> 'date')::date, v_day ->> 'title', v_day ->> 'city', v_day ->> 'notes', v_i)
    returning id into v_day_id;
    v_i := v_i + 1;

    for v_stop in select * from jsonb_array_elements(coalesce(v_day -> 'stops', '[]'::jsonb)) loop
      select id into v_place_id from public.places where trip_id = v_trip and key = v_stop ->> 'place_key';
      if v_place_id is null then
        raise exception 'stop refers to unknown place %', v_stop ->> 'place_key';
      end if;
      insert into public.stops (trip_id, day_id, place_id, position, planned_start, fixed, optional, note, travel)
      values (
        v_trip, v_day_id, v_place_id, (v_stop ->> 'position')::integer,
        nullif(v_stop ->> 'planned_start', '')::timestamptz,
        coalesce((v_stop ->> 'fixed')::boolean, false), coalesce((v_stop ->> 'optional')::boolean, false),
        v_stop ->> 'note', v_stop -> 'travel'
      );
    end loop;
  end loop;

  for v_item in select * from jsonb_array_elements(coalesce(p_payload -> 'budget_items', '[]'::jsonb)) loop
    insert into public.budget_items (trip_id, label, category, amount_base, original_amount, original_currency, estimated)
    values (
      v_trip, v_item ->> 'label', coalesce(v_item ->> 'category', 'other'),
      (v_item ->> 'amount_base')::numeric, (v_item ->> 'original_amount')::numeric,
      v_item ->> 'original_currency', coalesce((v_item ->> 'estimated')::boolean, true)
    );
  end loop;

  -- Costs that are already paid: one transaction per traveler, split to that traveler only.
  for v_tx in select * from jsonb_array_elements(coalesce(p_payload -> 'transactions', '[]'::jsonb)) loop
    v_payer := v_members[(v_tx ->> 'member_index')::integer + 1];
    if v_payer is null then
      raise exception 'transaction refers to unknown traveler index %', v_tx ->> 'member_index';
    end if;
    insert into public.transactions
      (trip_id, kind, description, category, amount, currency, fx_rate, amount_base, paid_by, incurred_on)
    values (
      v_trip, 'expense', v_tx ->> 'description', coalesce(v_tx ->> 'category', 'other'),
      (v_tx ->> 'amount')::numeric, v_tx ->> 'currency', (v_tx ->> 'fx_rate')::numeric,
      (v_tx ->> 'amount_base')::numeric, v_payer, (v_tx ->> 'incurred_on')::date
    ) returning id into v_tx_id;
    insert into public.transaction_splits (transaction_id, trip_id, member_id, share_base)
    values (v_tx_id, v_trip, v_payer, (v_tx ->> 'amount_base')::numeric);
  end loop;

  return v_trip;
end $$;

-- Table privileges for signed-in users (row-level security decides which rows).
-- Supabase usually grants these by default; stating them here makes the migration self-contained.
grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;

-- Functions are executable by PUBLIC by default; restrict to signed-in users.
revoke execute on function public.add_transaction(uuid, uuid, text, text, text, numeric, text, numeric, numeric, uuid, date, jsonb) from public, anon;
revoke execute on function public.link_member_by_email(uuid, text) from public, anon;
revoke execute on function public.import_trip(jsonb) from public, anon;
revoke execute on function public.api_calls_this_month() from public, anon;

grant execute on function public.add_transaction(uuid, uuid, text, text, text, numeric, text, numeric, numeric, uuid, date, jsonb) to authenticated;
grant execute on function public.link_member_by_email(uuid, text) to authenticated;
grant execute on function public.import_trip(jsonb) to authenticated;
grant execute on function public.api_calls_this_month() to authenticated;
