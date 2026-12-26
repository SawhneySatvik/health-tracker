-- What a second device needs besides the logs: the setup, health answers, concerns, medicines, the week, meals and what the coach remembers.
-- They are kept as small things that each change on their own, because two devices with no signal must be able to change two of them
-- without undoing each other. The tables `setup`, `concerns`, `medicines`, `marks`, `plans` and `facts` have no place for when each field
-- changed, or for what was taken away. They stay as they are, for work our server may do later.

/** As before, and three things more that some shapes need: one of several shapes, one fixed value, and nothing. */
create or replace function private.fits(shape jsonb, v jsonb) returns boolean language plpgsql immutable set search_path = '' as $$
declare k text; n numeric; i int;
begin
  if shape is null or v is null then return false; end if;
  if shape ? 'anyOf' then return exists (select 1 from jsonb_array_elements(shape -> 'anyOf') as s where private.fits(s, v)); end if;
  if jsonb_typeof(shape -> 'type') = 'array' then return exists (select 1 from jsonb_array_elements(shape -> 'type') as t where private.fits(shape || jsonb_build_object('type', t), v)); end if;
  if shape ? 'enum' and not shape -> 'enum' @> jsonb_build_array(v) then return false; end if;
  if shape ? 'const' and shape -> 'const' <> v then return false; end if;
  case shape ->> 'type'
  when 'null' then
    return jsonb_typeof(v) = 'null';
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

/**
 * The strict shape of each thing, copied from SHAPES in packages/store/src/items.ts. A test compares the two.
 * To change one: change items.ts, then replace this function in a new migration.
 */
create function private.shared_shape(kind text, id text) returns jsonb language sql immutable set search_path = '' as $$
  select coalesce(all_of -> kind, all_of -> (kind || '.' || id)) from (select $json${
    "about.name": {"type":"string","minLength":1,"maxLength":80},
    "about.birth_year": {"type":"integer","minimum":1900,"maximum":2100},
    "about.talk_level": {"type":"string","enum":["full","less","counts"]},
    "about.look": {"type":"object","properties":{"shape":{"type":"string","enum":["woman","man"]},"height_cm":{"type":"number","minimum":130,"maximum":210},"build":{"type":"number","minimum":0,"maximum":1},"muscle":{"type":"number","minimum":0,"maximum":1},"curves":{"type":"number","minimum":0,"maximum":1},"skin":{"type":"string","maxLength":20},"hair":{"type":"string","maxLength":30},"wear":{"type":"string","maxLength":20}},"required":["shape","height_cm","build","muscle","curves","skin","hair","wear"],"additionalProperties":false},
    "about.ready_at": {"type":"string","maxLength":40},
    "setup.goal": {"type":"string","enum":["move","stronger","lose","calm","manage"]},
    "setup.days": {"type":"integer","minimum":1,"maximum":7},
    "setup.minutes": {"type":"integer","minimum":5,"maximum":180},
    "setup.place": {"type":"string","enum":["home","gym","outside"]},
    "setup.kit": {"type":"array","items":{"type":"string","enum":["mat","chair","wall","step","bench","incline_bench","dumbbell","dumbbells"]}},
    "setup.food_type": {"type":"string","enum":["veg","egg","all","jain","vegan"]},
    "setup.doctor_agreed": {"type":"boolean"},
    "setup.height_cm": {"anyOf":[{"type":"number","minimum":100,"maximum":250},{"type":"null"}]},
    "setup.weight_kg": {"anyOf":[{"type":"number","minimum":20,"maximum":400},{"type":"null"}]},
    "setup.sex": {"anyOf":[{"type":"string","enum":["woman","man"]},{"type":"null"}]},
    "setup.time_zone": {"type":"string","minLength":1,"maxLength":60},
    "setup.meal_times": {"anyOf":[{"type":"object","properties":{"breakfast":{"type":"string","pattern":"^([01]\\d|2[0-3]):[0-5]\\d$"},"lunch":{"type":"string","pattern":"^([01]\\d|2[0-3]):[0-5]\\d$"},"dinner":{"type":"string","pattern":"^([01]\\d|2[0-3]):[0-5]\\d$"}},"required":["breakfast","lunch","dinner"],"additionalProperties":false},{"type":"null"}]},
    "answer": {"type":"boolean"},
    "concern": {"type":"object","properties":{"id":{"type":"string","maxLength":40},"kind":{"type":"string","enum":["pain","injury","condition","allergy","pregnancy"]},"what":{"anyOf":[{"type":"string","enum":["high_blood_pressure","heart","sugar_lowering_medicine","heart_slowing_medicine","pregnant","just_gave_birth","neck","shoulder","elbow","wrist","upper_back","lower_back","hip","knee","ankle","balance","eye_pressure","recent_operation"]},{"type":"string","minLength":1,"maxLength":80}]},"side":{"type":"string","enum":["left","right"]},"state":{"type":"string","enum":["now","better","gone"]}},"required":["id","kind","what","state"],"additionalProperties":false},
    "medicine": {"type":"object","properties":{"id":{"type":"string","maxLength":40},"name":{"type":"string","minLength":1,"maxLength":120},"ingredient":{"type":"string","maxLength":200},"strength":{"anyOf":[{"type":"string","maxLength":60},{"type":"null"}]},"times":{"maxItems":8,"type":"array","items":{"type":"string","pattern":"^([01]\\d|2[0-3]):[0-5]\\d$"}},"food":{"type":"string","enum":["with","before","after","any"]},"active":{"type":"boolean"}},"required":["id","name","ingredient","strength","times","food","active"],"additionalProperties":false},
    "mark": {"type":"object","properties":{"kind":{"type":"string","enum":["today_over","no_weight_goals"]},"until":{"anyOf":[{"type":"string","maxLength":40},{"type":"null"}]}},"required":["kind","until"],"additionalProperties":false},
    "fact": {"type":"object","properties":{"id":{"type":"string","maxLength":40},"realm":{"type":"string","enum":["home","move","food","health"]},"kind":{"type":"string","enum":["pain","injury","allergy","condition","medicine","like","dislike","habit","worked"]},"fact":{"type":"string","minLength":1,"maxLength":200},"words":{"anyOf":[{"type":"string","maxLength":500},{"type":"null"}]},"state":{"type":"string","enum":["asked","kept","replaced"]},"replaces":{"anyOf":[{"type":"string","maxLength":40},{"type":"null"}]},"made_at":{"type":"string","maxLength":40},"last_used":{"anyOf":[{"type":"string","maxLength":40},{"type":"null"}]},"until":{"anyOf":[{"type":"string","maxLength":40},{"type":"null"}]}},"required":["id","realm","kind","fact","words","state","replaces","made_at","last_used","until"],"additionalProperties":false},
    "day": {"maxItems":60,"type":"array","items":{"type":"object","properties":{"id":{"type":"string","maxLength":40},"day":{"type":"string","maxLength":40},"slot":{"type":"string","minLength":1},"kind":{"type":"string","minLength":1},"what":{"type":"string","minLength":1},"why":{"type":"array","items":{"type":"string"}},"state":{"type":"string","enum":["to_do","done","moved","let_go"]},"entry_id":{"anyOf":[{"type":"string","maxLength":40},{"type":"null"}]}},"required":["id","day","slot","kind","what","why","state","entry_id"],"additionalProperties":false}},
    "meal": {"type":"object","properties":{"day":{"type":"string","maxLength":40},"slot":{"type":"string","enum":["breakfast","lunch","snack","dinner"]},"parts":{"minItems":1,"type":"array","items":{"type":"object","properties":{"dish":{"type":"string","minLength":1},"n":{"type":"integer","exclusiveMinimum":0,"maximum":9007199254740991}},"required":["dish","n"],"additionalProperties":false}},"tried":{"type":"array","items":{"type":"string"}},"entry_id":{"anyOf":[{"type":"string","maxLength":40},{"type":"null"}]}},"required":["day","slot","parts","entry_id"],"additionalProperties":false},
    "idea": {"type":"object","properties":{"id":{"type":"string","maxLength":40},"day":{"type":"string","maxLength":40},"from":{"type":"string","enum":["move","food","mind","health"]},"round":{"anyOf":[{"type":"number","const":1},{"type":"number","const":2}]},"words":{"type":"string","maxLength":400},"change":{"type":"object","properties":{"on":{"type":"string","enum":["set","move","meal","breath","sleep"]},"do":{"type":"string","enum":["add","remove","swap","shift","lighten"]},"what":{"type":"string"},"to":{"type":"string"}},"required":["on","do","what"],"additionalProperties":false},"why":{"type":"array","items":{"type":"string"}},"outcome":{"type":"string","enum":["taken","trimmed","dropped"]},"rule":{"type":["string","null"]}},"required":["id","day","from","round","words","change","why","outcome","rule"],"additionalProperties":false},
    "council": {"maxItems":400,"type":"array","items":{"type":"string"}},
    "asked": {"maxItems":20,"type":"array","items":{"type":"string"}}
  }$json$::jsonb as all_of) as s
$$;

create table public.shared (
  person_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (length(kind) <= 20),
  id text not null check (length(id) between 1 and 80),
  -- Empty once it was taken away. The row stays, so that a device that was away hears of it.
  data jsonb,
  gone boolean not null default false,
  -- When the person changed it, by the device's clock, and never later than ours. The newest change of each thing is the one that counts.
  changed_at timestamptz not null default now(),
  made_at timestamptz not null default now(),
  server_at timestamptz not null default now(),
  primary key (person_id, kind, id),
  constraint gone_things_are_empty check (gone = (data is null)),
  constraint things_have_their_shape check (private.shared_shape(kind, id) is not null and (data is null or (length(data::text) <= 20000 and private.fits(private.shared_shape(kind, id), data))))
);
create index shared_by_server_at on public.shared (person_id, server_at);
create trigger stamp before insert or update on public.shared for each row execute function private.stamp();
alter table public.shared enable row level security;
revoke all on public.shared from public, anon, authenticated;
grant all on public.shared to service_role;
grant select, insert, update on public.shared to authenticated;
create policy own_read on public.shared for select to authenticated using (person_id = (select auth.uid()));
create policy own_add on public.shared for insert to authenticated with check (person_id = (select auth.uid()));
create policy own_change on public.shared for update to authenticated using (person_id = (select auth.uid())) with check (person_id = (select auth.uid()));

/** Has whoever asks said yes to keeping health data, and not taken it back? */
create function private.agreed() returns boolean language sql stable set search_path = '' as $$
  select exists (select 1 from public.consents c where c.person_id = (select auth.uid()) and c.what = 'health' and c.withdrawn_at is null)
$$;
/** A token outlives a deleted person by up to an hour. This looks at the person. */
create function private.still_here() returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from auth.users u where u.id = (select auth.uid()))
$$;

/** What the account page needs to know, and nothing of what is inside. */
create function public.my_account() returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'here', private.still_here(), 'agreed', private.agreed(),
    'logs', (select count(*) from public.entries e where e.person_id = (select auth.uid()) and e.data is not null and not exists (select 1 from public.entries n where n.person_id = e.person_id and n.replaces = e.id)),
    'things', (select count(*) from public.shared s where s.person_id = (select auth.uid()) and not s.gone))
$$;

/** The way in for logs: nothing is taken before the yes, or after it was taken back. */
create function public.send_entries(lines jsonb) returns jsonb language plpgsql set search_path = '' as $$
begin
  if not private.agreed() then raise exception 'There is no yes for health data.' using errcode = 'TA001'; end if;
  return public.add_entries(lines);
end $$;

/**
 * Takes what a device changed, answers for each, and gives back what is new since its last look, oldest first.
 * The newest change of a thing wins. A memory that was taken back stays taken back, whatever comes later: that is a promise.
 * Every thing that was sent also comes back as it now stands, so a device whose change lost hears what won.
 */
create function public.share_things(changes jsonb default null, mark timestamptz default null, how_many int default 200) returns jsonb language plpgsql set search_path = '' as $$
declare me uuid := auth.uid(); c jsonb; answers jsonb := '[]'; had public.shared; wins boolean; at_ timestamptz; empty boolean; page jsonb;
begin
  if not private.agreed() then raise exception 'There is no yes for health data.' using errcode = 'TA001'; end if;
  if changes is not null and (jsonb_typeof(changes) <> 'array' or jsonb_array_length(changes) > 200) then
    raise exception 'Send a list of at most 200 things' using errcode = 'invalid_parameter_value';
  end if;
  -- One device after another. The same lock as private.stamp().
  if changes is not null then perform pg_advisory_xact_lock(hashtextextended(me::text, 0)); end if;
  for c in select * from jsonb_array_elements(coalesce(changes, '[]')) loop
    begin
      at_ := least((c ->> 'at')::timestamptz, now()); empty := (c ->> 'gone')::boolean;
      select * into had from public.shared s where s.person_id = me and s.kind = c ->> 'kind' and s.id = c ->> 'id';
      wins := not found or (c ->> 'kind' = 'fact' and empty) or (at_ >= had.changed_at and not (had.kind = 'fact' and had.gone));
      insert into public.shared as s (person_id, kind, id, data, gone, changed_at)
      values (me, c ->> 'kind', c ->> 'id', case when not empty then c -> 'data' end, empty, at_)
      on conflict (person_id, kind, id) do update set
        data = case when wins then excluded.data else s.data end, gone = case when wins then excluded.gone else s.gone end, changed_at = case when wins then excluded.changed_at else s.changed_at end;
      answers := answers || jsonb_build_object('kind', c -> 'kind', 'id', c -> 'id', 'ok', true);
    exception
      when foreign_key_violation then raise;
      -- Only the code goes back. The message could quote what is inside.
      when data_exception or integrity_constraint_violation then
        answers := answers || jsonb_build_object('kind', c -> 'kind', 'id', c -> 'id', 'ok', false, 'why', sqlstate);
    end;
  end loop;
  with news as (
    select s.kind, s.id, s.data, s.gone, s.changed_at, s.server_at from public.shared s
    where s.person_id = me and s.server_at > coalesce(share_things.mark, '-infinity') order by s.server_at limit least(greatest(how_many, 1), 500)
  )
  select jsonb_build_object(
    'things', coalesce(jsonb_agg(jsonb_build_object('kind', n.kind, 'id', n.id, 'data', n.data, 'gone', n.gone, 'at', n.changed_at) order by n.server_at), '[]'),
    'mark', coalesce(max(n.server_at), share_things.mark), 'more', count(*) = least(greatest(how_many, 1), 500)) into page from news n;
  return page || jsonb_build_object('answers', answers);
end $$;

revoke execute on function public.my_account(), public.send_entries(jsonb), public.share_things(jsonb, timestamptz, int) from public, anon, service_role;
grant execute on function public.my_account(), public.send_entries(jsonb), public.share_things(jsonb, timestamptz, int) to authenticated;
revoke execute on all functions in schema private from public;
grant execute on function private.shared_shape(text, text) to authenticated, service_role;
grant execute on function private.agreed(), private.still_here() to authenticated;
