-- Optional Japanese name for a place, shown under the English name (and handy to show a taxi driver).
alter table public.places add column if not exists name_ja text;
