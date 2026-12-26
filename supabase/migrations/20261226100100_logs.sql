-- What happened. One table for every kind of log, only ever added to.

/**
 * The strict shape of each kind of log, copied from DATA in packages/store/src/entry.ts. A test compares the two.
 * To change one: change entry.ts, then replace this function in a new migration.
 */
create function private.entry_shape(kind text) returns jsonb language sql immutable set search_path = '' as $$
  select $json${
    "meal": {"type":"object","properties":{"slot":{"type":"string","enum":["breakfast","lunch","snack","dinner","other"]},"items":{"minItems":1,"type":"array","items":{"type":"object","properties":{"dish":{"type":"string","minLength":1},"how_much":{"type":"string","minLength":1},"grams":{"type":"array","prefixItems":[{"type":"number","minimum":0},{"type":"number","minimum":0}],"items":false,"minItems":2,"maxItems":2},"kcal":{"type":"array","prefixItems":[{"type":"number","minimum":0},{"type":"number","minimum":0}],"items":false,"minItems":2,"maxItems":2},"protein_g":{"type":"array","prefixItems":[{"type":"number","minimum":0},{"type":"number","minimum":0}],"items":false,"minItems":2,"maxItems":2}},"required":["dish","how_much"],"additionalProperties":false}}},"required":["slot","items"],"additionalProperties":false},
    "water": {"type":"object","properties":{"ml":{"type":"number","minimum":1,"maximum":5000}},"required":["ml"],"additionalProperties":false},
    "set": {"type":"object","properties":{"move":{"type":"string"},"card_version":{"type":"integer","exclusiveMinimum":0,"maximum":9007199254740991},"reps":{"type":"number","minimum":0,"maximum":500},"seconds":{"type":"number","minimum":0,"maximum":7200},"kg":{"type":"number","minimum":0,"maximum":300},"side":{"type":"string","enum":["left","right"]},"felt":{"type":"string","enum":["easy","right","hard"]}},"required":["move","card_version"],"additionalProperties":false},
    "workout": {"type":"object","properties":{"name":{"type":"string"},"minutes":{"type":"number","minimum":0,"maximum":600},"sets":{"type":"integer","minimum":0,"maximum":9007199254740991}},"required":["name","minutes","sets"],"additionalProperties":false},
    "breath": {"type":"object","properties":{"which":{"type":"string"},"minutes":{"type":"number","minimum":0,"maximum":180}},"required":["which","minutes"],"additionalProperties":false},
    "sleep": {"type":"object","properties":{"hours":{"type":"number","minimum":0,"maximum":24},"from":{"type":"string","pattern":"^([01]\\d|2[0-3]):[0-5]\\d$"},"to":{"type":"string","pattern":"^([01]\\d|2[0-3]):[0-5]\\d$"},"felt":{"type":"string","enum":["poor","okay","good"]}},"required":["hours"],"additionalProperties":false},
    "mood": {"type":"object","properties":{"is":{"type":"string","enum":["low","okay","good"]}},"required":["is"],"additionalProperties":false},
    "weight": {"type":"object","properties":{"kg":{"type":"number","minimum":20,"maximum":400}},"required":["kg"],"additionalProperties":false},
    "pressure": {"type":"object","properties":{"high":{"type":"number","minimum":40,"maximum":300},"low":{"type":"number","minimum":20,"maximum":200},"pulse":{"type":"number","minimum":20,"maximum":250}},"required":["high","low"],"additionalProperties":false},
    "sugar": {"type":"object","properties":{"mg_dl":{"type":"number","minimum":10,"maximum":1000},"when":{"type":"string","enum":["fasting","before_food","after_food","other"]}},"required":["mg_dl","when"],"additionalProperties":false},
    "dose": {"type":"object","properties":{"medicine":{"type":"string"},"taken":{"type":"boolean"}},"required":["medicine","taken"],"additionalProperties":false},
    "pain": {"type":"object","properties":{"part":{"type":"string"},"side":{"type":"string","enum":["left","right"]},"how_bad":{"type":"number","minimum":0,"maximum":10},"sharp":{"type":"boolean"}},"required":["part"],"additionalProperties":false},
    "note": {"type":"object","properties":{"words":{"type":"string","maxLength":2000}},"required":["words"],"additionalProperties":false},
    "unread": {"type":"object","properties":{"words":{"type":"string","maxLength":2000}},"required":["words"],"additionalProperties":false}
  }$json$::jsonb -> kind
$$;

create table public.entries (
  id uuid not null,
  person_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (private.entry_shape(kind) is not null),
  happened_at timestamptz not null,
  day date not null,
  source text not null check (source in ('voice', 'photo', 'tap', 'usual', 'coach')),
  sure text not null check (sure in ('said', 'confirmed', 'guess')),
  -- Null once the log has been removed.
  data jsonb,
  -- Not a foreign key: lines from two devices can arrive in any order, and one may never come.
  replaces uuid check (replaces <> id),
  gone boolean not null default false,
  -- When the device wrote the line, by its own clock. Only settles which of two fixes made apart is shown.
  made_at timestamptz not null default now(),
  server_at timestamptz not null default now(),
  -- With the person in the key, nobody can take an id that someone else's device has made.
  primary key (person_id, id),
  constraint removed_lines_are_empty check (not gone or (data is null and replaces is not null)),
  constraint data_has_its_shape check (data is null or (length(data::text) <= 20000 and private.fits(private.entry_shape(kind), data)))
);
create index entries_by_day on public.entries (person_id, day);
create index entries_by_server_at on public.entries (person_id, server_at);
create index entries_by_replaces on public.entries (person_id, replaces) where replaces is not null;

/**
 * Removing a log empties it, along with every earlier and later version of it, whichever arrives first.
 * A fix made on another phone before it heard of the removal is emptied too: a removal is a promise.
 */
create function private.empty_removed() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  with recursive up as (
    select e.id, e.replaces from public.entries e where e.person_id = new.person_id and e.id = new.id
    union
    select e.id, e.replaces from public.entries e join up on e.id = up.replaces where e.person_id = new.person_id
  ), family as (
    select id from up
    union
    select e.id from public.entries e join family f on e.replaces = f.id where e.person_id = new.person_id
  )
  update public.entries e set data = null
  where e.person_id = new.person_id and e.data is not null and e.id in (select id from family)
    and exists (select 1 from public.entries g where g.person_id = new.person_id and g.gone and g.id in (select id from family));
  return null;
end $$;

-- A workout in progress. Sent after each set, so another device can carry on from it.
create table public.sessions (
  id uuid not null default gen_random_uuid(),
  person_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  workout text not null check (length(workout) between 1 and 80),
  step smallint not null default 0 check (step between 0 and 200),
  "set" smallint not null default 0 check ("set" between 0 and 50),
  rep smallint not null default 0 check (rep between 0 and 500),
  -- How far this person goes in each part of the move, when it isn't the card's usual.
  range jsonb not null default '{}' check (jsonb_typeof(range) = 'object' and length(range::text) <= 2000),
  ended_at timestamptz,
  made_at timestamptz not null default now(),
  server_at timestamptz not null default now(),
  primary key (person_id, id)
);
create index sessions_by_server_at on public.sessions (person_id, server_at);

create trigger stamp before insert or update on public.entries for each row execute function private.stamp();
create trigger empty_removed after insert on public.entries for each row execute function private.empty_removed();
create trigger stamp before insert or update on public.sessions for each row execute function private.stamp();

alter table public.entries enable row level security;
alter table public.sessions enable row level security;
revoke all on public.entries, public.sessions from public, anon, authenticated;
grant all on public.entries, public.sessions to service_role;
grant select, insert on public.entries to authenticated;
grant select, insert, update, delete on public.sessions to authenticated;

-- No way to change or remove a line: a fix is a new line, and so is a removal.
create policy own_read on public.entries for select to authenticated using (person_id = (select auth.uid()));
create policy own_add on public.entries for insert to authenticated with check (person_id = (select auth.uid()));
create policy own on public.sessions for all to authenticated using (person_id = (select auth.uid())) with check (person_id = (select auth.uid()));

/**
 * Takes a device's waiting lines and answers for each one, so that a single bad line can't hold up the rest.
 * Sending a line twice changes nothing. A fault that isn't the line's own (no such account, say) fails the whole call, and the device tries again.
 */
create function public.add_entries(lines jsonb) returns jsonb language plpgsql set search_path = '' as $$
declare l jsonb; answers jsonb := '[]';
begin
  if jsonb_typeof(lines) is distinct from 'array' or jsonb_array_length(lines) > 200 then
    raise exception 'Send a list of at most 200 lines' using errcode = 'invalid_parameter_value';
  end if;
  for l in select * from jsonb_array_elements(lines) loop
    begin
      if (l ->> 'person_id')::uuid is distinct from (select auth.uid()) then raise check_violation; end if;
      insert into public.entries (id, person_id, kind, happened_at, day, source, sure, data, replaces, gone, made_at)
      values ((l ->> 'id')::uuid, (l ->> 'person_id')::uuid, l ->> 'kind', (l ->> 'happened_at')::timestamptz, (l ->> 'day')::date, l ->> 'source', l ->> 'sure',
        nullif(l -> 'data', 'null'), (l ->> 'replaces')::uuid, (l ->> 'gone')::boolean, (l ->> 'made_at')::timestamptz)
      on conflict (person_id, id) do nothing;
      answers := answers || jsonb_build_object('id', l -> 'id', 'ok', true);
    exception
      when foreign_key_violation then raise;
      -- Only the code goes back. The message could quote what the person said.
      when data_exception or integrity_constraint_violation then
        answers := answers || jsonb_build_object('id', l -> 'id', 'ok', false, 'why', sqlstate);
    end;
  end loop;
  return answers;
end $$;

/** What is new since the last look, oldest first, from the two weeks a device keeps, and every fix and removal, since one may have moved a log to another day. Pass back the `mark` exactly as given: it is finer than a JavaScript date. */
create function public.entries_since(mark timestamptz default null, how_many int default 500) returns jsonb language sql stable set search_path = '' as $$
  with page as (
    select e.id, e.person_id, e.kind, e.happened_at, e.day, e.source, e.sure, e.data, e.replaces, e.gone, e.made_at, e.server_at
    from public.entries e
    where e.person_id = (select auth.uid()) and e.server_at > coalesce(entries_since.mark, '-infinity') and (e.day >= (now() - interval '15 days')::date or e.replaces is not null)
    order by e.server_at limit least(greatest(how_many, 1), 500)
  )
  select jsonb_build_object(
    'lines', coalesce(jsonb_agg(to_jsonb(page) - 'server_at' order by page.server_at), '[]'),
    'mark', coalesce(max(page.server_at), entries_since.mark),
    'more', count(*) = least(greatest(how_many, 1), 500),
    'now', now()
  ) from page
$$;

revoke execute on function public.add_entries(jsonb), public.entries_since(timestamptz, int) from public, anon, service_role;
grant execute on function public.add_entries(jsonb), public.entries_since(timestamptz, int) to authenticated;
revoke execute on all functions in schema private from public;
grant execute on function private.entry_shape(text) to authenticated, service_role;
