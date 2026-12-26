-- Who you are. Each row belongs to one person, and the rules let only that person near it.
-- Supabase hands every new table to `anon` and `authenticated` by itself, so each file takes that back first
-- and then gives out only what is needed.

-- Helpers live here. The API does not offer this schema, so nobody can call them from outside.
create schema private;
revoke all on schema private from public;
grant usage on schema private to authenticated, service_role;

create function private.is_guest() returns boolean language sql stable set search_path = '' as $$
  select coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false)
$$;

/** Is this JSON of that shape? Reads the part of JSON Schema that our own shapes use. Anything it doesn't know is refused. */
create function private.fits(shape jsonb, v jsonb) returns boolean language plpgsql immutable set search_path = '' as $$
declare k text; n numeric; i int;
begin
  if shape is null or v is null then return false; end if;
  if shape ? 'enum' and not shape -> 'enum' @> jsonb_build_array(v) then return false; end if;
  case shape ->> 'type'
  when 'object' then
    if jsonb_typeof(v) <> 'object' or not v ?& array(select jsonb_array_elements_text(shape -> 'required')) then return false; end if;
    for k in select jsonb_object_keys(v) loop
      if not private.fits(shape -> 'properties' -> k, v -> k) then return false; end if;
    end loop;
  when 'array' then
    if jsonb_typeof(v) <> 'array' or jsonb_array_length(v) < coalesce((shape ->> 'minItems')::int, 0) or jsonb_array_length(v) > coalesce((shape ->> 'maxItems')::int, 200) then return false; end if;
    for i in 0 .. jsonb_array_length(v) - 1 loop
      if not private.fits(coalesce(shape -> 'prefixItems' -> i, shape -> 'items'), v -> i) then return false; end if;
    end loop;
    -- Every pair in our shapes is a range, and JSON Schema has no way to say "low first".
    if shape ? 'prefixItems' and (v ->> 0)::numeric > (v ->> 1)::numeric then return false; end if;
  when 'string' then
    if jsonb_typeof(v) <> 'string' then return false; end if;
    if length(v #>> '{}') not between coalesce((shape ->> 'minLength')::int, 0) and coalesce((shape ->> 'maxLength')::int, 2000) then return false; end if;
    if shape ? 'pattern' and (v #>> '{}') !~ (shape ->> 'pattern') then return false; end if;
  when 'number', 'integer' then
    if jsonb_typeof(v) <> 'number' then return false; end if;
    n := (v #>> '{}')::numeric;
    if n < (shape ->> 'minimum')::numeric or n > (shape ->> 'maximum')::numeric or n <= (shape ->> 'exclusiveMinimum')::numeric then return false; end if;
    if shape ->> 'type' = 'integer' and n <> trunc(n) then return false; end if;
  when 'boolean' then
    if jsonb_typeof(v) <> 'boolean' then return false; end if;
  else return false;
  end case;
  return true;
end $$;

create function private.is_zone(zone text) returns boolean language plpgsql stable set search_path = '' as $$
begin
  perform now() at time zone zone;
  return zone is not null;
exception when invalid_parameter_value then return false;
end $$;

create function private.are_times(times text[]) returns boolean language sql immutable set search_path = '' as $$
  select coalesce(bool_and(t is not null and t ~ '^([01]\d|2[0-3]):[0-5]\d$'), true) from unnest(times) as t
$$;

/**
 * Sets `server_at`, which is how a device asks "what's new since my last look?".
 * One person's rows are written one after another, and each gets a later time than the last. Without that, a slow write could
 * land behind a mark that another device has already passed, and never be seen there.
 */
create function private.stamp() returns trigger language plpgsql security definer set search_path = '' as $$
declare latest timestamptz;
begin
  perform pg_advisory_xact_lock(hashtextextended(new.person_id::text, 0));
  execute format('select max(server_at) from %I.%I where person_id = $1', tg_table_schema, tg_table_name) into latest using new.person_id;
  new.server_at := greatest(clock_timestamp(), latest + interval '1 microsecond');
  return new;
end $$;

create table public.people (
  id uuid not null default gen_random_uuid() unique,
  person_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  guest boolean not null default true,
  name text check (length(name) between 1 and 80),
  language text not null default 'en' check (language in ('en', 'hi', 'bn', 'ta', 'te', 'mr', 'gu', 'kn', 'ml', 'pa', 'od')),
  birth_year smallint check (birth_year between 1900 and extract(year from now()) - 18),
  time_zone text not null default 'Asia/Kolkata' check (private.is_zone(time_zone)),
  look text not null default 'auto' check (look in ('auto', 'day', 'night')),
  talk_level text not null default 'full' check (talk_level in ('full', 'less', 'counts')),
  body jsonb check (jsonb_typeof(body) = 'object' and length(body::text) <= 1000),
  made_at timestamptz not null default now(),
  server_at timestamptz not null default now()
);

/** A guest gets less live talk and no phone calls, so the mark comes from the sign-in and never from what was sent. */
create function private.mark_guest() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.person_id = auth.uid() then new.guest := private.is_guest();
  elsif tg_op = 'UPDATE' then new.guest := old.guest; end if;
  return new;
end $$;
create trigger mark_guest before insert or update on public.people for each row execute function private.mark_guest();

create table public.setup (
  id uuid not null default gen_random_uuid() unique,
  person_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  goal text check (goal in ('move', 'stronger', 'lose', 'calm', 'manage')),
  days smallint check (days between 1 and 7),
  minutes smallint check (minutes between 5 and 180),
  place text check (place in ('home', 'gym', 'outside')),
  kit text[] not null default '{}' check (kit <@ array['mat', 'chair', 'wall', 'step', 'bench', 'incline_bench', 'dumbbell', 'dumbbells']),
  food_type text check (food_type in ('veg', 'egg', 'all', 'jain', 'vegan')),
  meal_times jsonb check (jsonb_typeof(meal_times) = 'object' and length(meal_times::text) <= 500),
  -- Eight answers: true, false, or null for not answered.
  screen jsonb check (jsonb_typeof(screen) = 'array' and jsonb_array_length(screen) = 8 and not jsonb_path_exists(screen, '$[*] ? (@.type() != "boolean" && @.type() != "null")')),
  screen_result text check (screen_result in ('go', 'gentle', 'doctor')),
  -- Not in data.md yet, but "until the person says a doctor has agreed" in safety.md needs somewhere to live.
  doctor_agreed boolean not null default false,
  height_cm numeric check (height_cm between 100 and 250),
  weight_kg numeric check (weight_kg between 20 and 400),
  sex text check (sex in ('woman', 'man')),
  made_at timestamptz not null default now(),
  server_at timestamptz not null default now()
);

create table public.concerns (
  id uuid not null default gen_random_uuid(),
  person_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind in ('pain', 'injury', 'condition', 'allergy', 'pregnancy')),
  part text check (length(part) between 1 and 80),
  side text check (side in ('left', 'right')),
  note text check (length(note) <= 500),
  since date,
  state text not null default 'now' check (state in ('now', 'better', 'gone')),
  made_at timestamptz not null default now(),
  server_at timestamptz not null default now(),
  primary key (person_id, id)
);

create table public.medicines (
  id uuid not null default gen_random_uuid(),
  person_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (length(name) between 1 and 120),
  strength text check (length(strength) <= 60),
  ingredient text check (length(ingredient) <= 200),
  times text[] not null default '{}' check (private.are_times(times)),
  -- 0 is Sunday. Empty means every day.
  days smallint[] not null default '{}' check (days <@ array[0, 1, 2, 3, 4, 5, 6]::smallint[]),
  food text not null default 'any' check (food in ('with', 'before', 'after', 'any')),
  active boolean not null default true,
  confirmed_at timestamptz,
  made_at timestamptz not null default now(),
  server_at timestamptz not null default now(),
  primary key (person_id, id)
);

-- A mark may come from Mind. It has no place to say so, and none for a reason.
create table public.marks (
  id uuid not null default gen_random_uuid(),
  person_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind in ('today_over', 'no_weight_goals')),
  until timestamptz check (until is not null or kind <> 'today_over'),
  made_at timestamptz not null default now(),
  server_at timestamptz not null default now(),
  primary key (person_id, id)
);

create table public.consents (
  id uuid not null default gen_random_uuid(),
  person_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  what text not null check (what in ('health', 'mind', 'push', 'calls')),
  given_at timestamptz not null default now(),
  withdrawn_at timestamptz,
  words_version text not null check (length(words_version) between 1 and 40),
  made_at timestamptz not null default now(),
  server_at timestamptz not null default now(),
  primary key (person_id, id)
);

create trigger stamp before insert or update on public.people for each row execute function private.stamp();
create trigger stamp before insert or update on public.setup for each row execute function private.stamp();
create trigger stamp before insert or update on public.concerns for each row execute function private.stamp();
create trigger stamp before insert or update on public.medicines for each row execute function private.stamp();
create trigger stamp before insert or update on public.marks for each row execute function private.stamp();
create trigger stamp before insert or update on public.consents for each row execute function private.stamp();

alter table public.people enable row level security;
alter table public.setup enable row level security;
alter table public.concerns enable row level security;
alter table public.medicines enable row level security;
alter table public.marks enable row level security;
alter table public.consents enable row level security;

revoke all on public.people, public.setup, public.concerns, public.medicines, public.marks, public.consents from public, anon, authenticated;
grant all on public.people, public.setup, public.concerns, public.medicines, public.marks, public.consents to service_role;
grant select, insert, update on public.people, public.setup to authenticated;
grant select, insert, update, delete on public.concerns, public.medicines to authenticated;
grant select, insert, delete on public.marks to authenticated;
grant select, insert, update (withdrawn_at) on public.consents to authenticated;

create policy own_read on public.people for select to authenticated using (person_id = (select auth.uid()));
create policy own_add on public.people for insert to authenticated with check (person_id = (select auth.uid()));
create policy own_change on public.people for update to authenticated using (person_id = (select auth.uid())) with check (person_id = (select auth.uid()));

create policy own_read on public.setup for select to authenticated using (person_id = (select auth.uid()));
create policy own_add on public.setup for insert to authenticated with check (person_id = (select auth.uid()));
create policy own_change on public.setup for update to authenticated using (person_id = (select auth.uid())) with check (person_id = (select auth.uid()));

create policy own on public.concerns for all to authenticated using (person_id = (select auth.uid())) with check (person_id = (select auth.uid()));
create policy own on public.medicines for all to authenticated using (person_id = (select auth.uid())) with check (person_id = (select auth.uid()));

create policy own_read on public.marks for select to authenticated using (person_id = (select auth.uid()));
create policy own_add on public.marks for insert to authenticated with check (person_id = (select auth.uid()));
-- "Today is over" holds until tomorrow, whoever asks.
create policy own_remove on public.marks for delete to authenticated using (person_id = (select auth.uid()) and kind = 'no_weight_goals');

create policy own_read on public.consents for select to authenticated using (person_id = (select auth.uid()));
create policy own_add on public.consents for insert to authenticated with check (person_id = (select auth.uid()) and (what <> 'calls' or not private.is_guest()));
-- A yes can be taken back, once. Saying yes again is a new row, so what was agreed and when stays true.
create policy own_withdraw on public.consents for update to authenticated using (person_id = (select auth.uid()) and withdrawn_at is null) with check (person_id = (select auth.uid()) and withdrawn_at is not null);

/**
 * The settings a device shares: saves what changed, if anything, and gives back what the record holds. Starts the person's row the first time.
 * The last change to arrive wins, whatever the phones' clocks say.
 */
create function public.my_settings(changed jsonb default null) returns jsonb language plpgsql set search_path = '' as $$
declare p public.people;
begin
  insert into public.people (person_id) values (auth.uid()) on conflict (person_id) do nothing;
  if changed ?| array['language', 'look', 'body'] then
    update public.people set
      language = coalesce(changed ->> 'language', language), look = coalesce(changed ->> 'look', look),
      body = case when changed ? 'body' then nullif(changed -> 'body', 'null') else body end
    where person_id = auth.uid();
  end if;
  select * into strict p from public.people where person_id = auth.uid();
  return jsonb_build_object('language', p.language, 'look', p.look, 'body', p.body);
end $$;
revoke execute on function public.my_settings(jsonb) from public, anon, service_role;
grant execute on function public.my_settings(jsonb) to authenticated;

-- The rules and checks above run as whoever is asking, so they may use the helpers. The triggers need no such leave.
revoke execute on all functions in schema private from public;
grant execute on function private.is_guest(), private.fits(jsonb, jsonb), private.is_zone(text), private.are_times(text[]) to authenticated, service_role;
