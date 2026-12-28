-- A night read from Google Health says so. Nothing else changes.
alter table public.entries drop constraint entries_source_check;
alter table public.entries add constraint entries_source_check check (source in ('voice', 'photo', 'tap', 'usual', 'coach', 'google_health'));
