-- Notifications: where a device can be reached, what it wants to hear, and what was already sent.
-- Times only, for workouts and medicines: never a name, never what for. Nobody reaches the tables, only the functions at the end.

create table private.push_addresses (
  id uuid primary key default gen_random_uuid(),
  -- Whose it is: somebody with an account, or the buddy's side of a pair. An address of a link goes with the pair.
  person uuid references auth.users (id) on delete cascade,
  pair uuid,
  side text,
  -- As the browser gave them. The words of a notification are locked with these two, so the push service in between can't read them.
  endpoint text not null check (length(endpoint) between 10 and 1000),
  p256dh text not null check (length(p256dh) between 80 and 100),
  auth text not null check (length(auth) between 20 and 30),
  kinds text[] not null check (kinds <@ array['nudge', 'workout', 'medicine', 'quiet', 'back'] and cardinality(kinds) > 0),
  language text not null check (language in ('en', 'hi', 'bn', 'ta', 'te', 'mr', 'gu', 'kn', 'ml', 'od')),
  zone text not null check (private.is_zone(zone)),
  -- Times in a row that it couldn't be reached.
  fails int not null default 0,
  made_at timestamptz not null default now(),
  foreign key (pair, side) references private.pair_sides (pair, side) on delete cascade,
  constraint one_owner check ((person is null) = (pair is not null) and (pair is null) = (side is null)),
  constraint a_link_hears_two_kinds check (person is not null or kinds <@ array['nudge', 'quiet'])
);
-- One browser is one address. Whoever signed in there last has it.
create unique index push_address_of_a_person on private.push_addresses (endpoint) where person is not null;
create unique index push_address_of_a_link on private.push_addresses (endpoint) where pair is not null;
create index push_addresses_by_person on private.push_addresses (person);
create index push_addresses_by_pair on private.push_addresses (pair, side);

create table private.push_people (
  person uuid primary key references auth.users (id) on delete cascade,
  workout_at text check (workout_at is null or private.are_times(array[workout_at])),
  -- 0 is Sunday.
  workout_days smallint[] not null default '{}' check (workout_days <@ array[0, 1, 2, 3, 4, 5, 6]::smallint[]),
  medicine_at text[] not null default '{}' check (private.are_times(medicine_at) and cardinality(medicine_at) <= 12),
  -- Quiet days are counted from the later of the two: the day this began, and the last day they moved. And the days of rest around it.
  began date not null,
  moved_on date,
  rests date[] not null default '{}' check (cardinality(rests) <= 30),
  -- Nothing but medicines until then. No reason is kept: a tap on "quiet for today" looks the same as anything else.
  hold_until timestamptz,
  -- No word about moving, from this day on, until they have moved on a later one. That day stands beside it, because they may take the movement back.
  still_since date,
  moved_again date,
  constraint no_workout_at_night check (workout_at is null or workout_at between '08:00' and '20:59')
);

-- What was claimed for sending. A row here means nobody else sends it. The claim comes first, so nothing goes out twice.
create table private.push_sent (
  address uuid not null references private.push_addresses (id) on delete cascade,
  kind text not null,
  key text not null check (length(key) <= 80),
  at timestamptz not null default now(),
  primary key (address, kind, key)
);

alter table private.push_addresses enable row level security;
alter table private.push_people enable row level security;
alter table private.push_sent enable row level security;
revoke all on private.push_addresses, private.push_people, private.push_sent from public, anon, authenticated, service_role;

/** Whether they were told to be still, and haven't moved again. The one place that says so. */
create function private.is_still(p private.push_people) returns boolean language sql immutable set search_path = '' as $$ select p.still_since is not null and p.moved_again is null $$;
/** Awake, where they are: from 8 in the morning to 9 at night. */
create function private.awake(zone text) returns boolean language sql stable set search_path = '' as $$
  select (clock_timestamp() at time zone zone)::time >= '08:00' and (clock_timestamp() at time zone zone)::time < '21:00'
$$;

/** Keeps an address. Coming again changes its switches. The oldest goes when there are too many. */
create function private.keep_address(person uuid, pair uuid, side text, endpoint text, p256dh text, auth text, kinds text[], language text, zone text, most int) returns void language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare real_zone text := case when private.is_zone(keep_address.zone) then keep_address.zone else 'Asia/Kolkata' end;
begin
  delete from private.push_addresses a where a.endpoint = keep_address.endpoint and (a.person is null) = (keep_address.person is null)
    and (a.person, a.pair, a.side) is distinct from (keep_address.person, keep_address.pair, keep_address.side);
  update private.push_addresses a set p256dh = keep_address.p256dh, auth = keep_address.auth, kinds = keep_address.kinds, language = keep_address.language, zone = real_zone, fails = 0
  where a.endpoint = keep_address.endpoint and (a.person is null) = (keep_address.person is null);
  if not found then
    insert into private.push_addresses (person, pair, side, endpoint, p256dh, auth, kinds, language, zone)
    values (keep_address.person, keep_address.pair, keep_address.side, keep_address.endpoint, keep_address.p256dh, keep_address.auth, keep_address.kinds, keep_address.language, real_zone)
    on conflict do nothing; -- Another tab was a moment faster, with the same address.
  end if;
  delete from private.push_addresses a where a.id in (
    select x.id from private.push_addresses x where x.person is not distinct from keep_address.person and x.pair is not distinct from keep_address.pair and x.side is not distinct from keep_address.side order by x.made_at desc, x.id offset most);
end $$;
/** Where they are, as their newest device says it. */
create function private.zone_of(person uuid) returns text language sql stable security definer set search_path = '' as $$
  select coalesce((select a.zone from private.push_addresses a where a.person = zone_of.person order by a.made_at desc, a.id limit 1), 'Asia/Kolkata')
$$;

-- For the person who is signed in.

create function public.push_look(endpoint text default null) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'kinds', coalesce((select to_jsonb(a.kinds) from private.push_addresses a where a.person = private.me() and a.endpoint = push_look.endpoint), '[]'),
    'workout', (select jsonb_build_object('at', p.workout_at, 'days', to_jsonb(p.workout_days)) from private.push_people p where p.person = private.me() and p.workout_at is not null),
    'medicine', coalesce((select to_jsonb(p.medicine_at) from private.push_people p where p.person = private.me()), '[]'))
$$;
/** A buddy with an account who only wants to hear of nudges needs no yes for health data. The kinds that say something about themself do. */
create function public.push_on(endpoint text, p256dh text, auth text, kinds text[], language text, zone text) returns void language plpgsql security definer set search_path = '' as $$
declare first boolean := not exists (select 1 from private.push_addresses a where a.person = private.me());
begin
  if push_on.kinds && array['workout', 'medicine', 'back'] then perform private.must_agree(); end if;
  perform private.keep_address(private.me(), null, null, push_on.endpoint, push_on.p256dh, push_on.auth, push_on.kinds, push_on.language, push_on.zone, 5);
  -- Quiet days are counted from here until the device says when they last moved.
  insert into private.push_people as p (person, began) values (private.me(), private.today_in(private.zone_of(private.me()))) on conflict (person) do update set began = case when first then excluded.began else p.began end;
end $$;
/** With the last address, the times go too. Only the quiet after a danger sign stays for as long as it lasts, or switching off and on again would end it. */
create function public.push_off(endpoint text) returns void language plpgsql security definer set search_path = '' as $$
begin
  delete from private.push_addresses a where a.person = private.me() and a.endpoint = push_off.endpoint;
  if exists (select 1 from private.push_addresses a where a.person = private.me()) then return; end if;
  delete from private.push_people p where p.person = private.me() and not private.is_still(p) and coalesce(p.hold_until, '-infinity') < now();
  update private.push_people p set workout_at = null, workout_days = '{}', medicine_at = '{}', rests = '{}', moved_on = null where p.person = private.me();
end $$;
/** With nobody to remind, nothing is kept. */
create function public.push_times(workout jsonb, medicine text[]) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.must_agree();
  update private.push_people p set workout_at = workout ->> 'at', workout_days = case when workout ->> 'at' is null then '{}' else array(select distinct d::smallint from jsonb_array_elements_text(workout -> 'days') as d order by 1) end,
    medicine_at = array(select distinct m from unnest(medicine) as m order by m)
  where p.person = private.me() and exists (select 1 from private.push_addresses a where a.person = p.person);
end $$;
/** The same days a buddy gets, but here only the last movement and the rests are kept. */
create function public.push_days(days jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare today date := private.today_in(private.zone_of(private.me())); moved date; p private.push_people;
begin
  perform private.must_agree();
  select * into p from private.push_people x where x.person = private.me() for update; if not found then return; end if;
  select max((x ->> 'day')::date) into moved from jsonb_array_elements(days) as x where x ->> 'what' = 'moved' and (x ->> 'day')::date <= today;
  update private.push_people x set moved_on = greatest(p.moved_on, moved),
    -- The movement of the morning doesn't count for a hold that came at noon. One of this week that isn't there any more was taken back, and the quiet stands again.
    moved_again = case when moved > p.still_since then moved when p.moved_again >= today - 6 then null else p.moved_again end,
    rests = array(select (r ->> 'day')::date from jsonb_array_elements(days) as r where r ->> 'what' = 'rest' and (r ->> 'day')::date between today - 6 and today + 7
      union select o.d from unnest(p.rests) as o (d) where o.d between today - 14 and today - 7)
  where x.person = p.person;
end $$;
/** Nothing but medicines until 4 in the morning and for 8 hours at least, and with `until_moved` no word about moving after that either. It is kept for somebody with no notifications too: they may switch them on tomorrow, on another device. */
create function public.push_hold(how text) returns void language plpgsql security definer set search_path = '' as $$
declare zone text := private.zone_of(private.me());
begin
  -- Without a yes for health data nothing new is written down.
  if private.agreed() then insert into private.push_people (person, began) values (private.me(), private.today_in(zone)) on conflict do nothing; end if;
  update private.push_people p set still_since = case how when 'until_moved' then private.today_in(zone) when 'today' then p.still_since end, moved_again = case how when 'today' then p.moved_again end,
    hold_until = case when how <> 'off' then greatest(((private.today_in(zone) + 1) + time '04:00') at time zone zone, clock_timestamp() + interval '8 hours') end
  where p.person = private.me();
end $$;

-- For a link. Our server alone.

create function public.link_push(link text, endpoint text default null, off boolean default false) returns jsonb language plpgsql security definer set search_path = '' as $$
declare o record;
begin
  select * into o from private.open_link(link_push.link, 'with', 30, 600);
  if o.pair is null then return null; end if; if o.often then return '{"no": "often"}'; end if;
  if off then delete from private.push_addresses a where a.pair = o.pair and a.side = 'buddy' and a.endpoint = link_push.endpoint; end if;
  return jsonb_build_object('kinds', coalesce((select to_jsonb(a.kinds) from private.push_addresses a where a.pair = o.pair and a.side = 'buddy' and a.endpoint = link_push.endpoint), '[]'));
end $$;
create function public.link_push_on(link text, endpoint text, p256dh text, auth text, kinds text[], language text, zone text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare o record;
begin
  select * into o from private.open_link(link_push_on.link, 'with', 30, 600);
  if o.pair is null then return null; end if; if o.often then return '{"no": "often"}'; end if;
  if not exists (select 1 from private.pairs p where p.id = o.pair and p.state = 'on') then return '{"no": "none"}'; end if;
  perform private.keep_address(null, o.pair, 'buddy', link_push_on.endpoint, link_push_on.p256dh, link_push_on.auth, link_push_on.kinds, link_push_on.language, link_push_on.zone, 2);
  return jsonb_build_object('kinds', to_jsonb(link_push_on.kinds));
end $$;
/** Whoever takes the invitation with an account uses that from then on. The link's addresses go. */
create function private.link_was_taken() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  delete from private.push_addresses a where a.pair = new.pair and a.side = new.side;
  return null;
end $$;
create trigger link_was_taken after update of who on private.pair_sides for each row when (old.who is null and new.who is not null) execute function private.link_was_taken();

-- Sending. Everything below claims first, and gives back only what this caller may send now.

/** Which side of a pair an address listens for. */
create view private.push_ears as
  select a.id as address, a.pair, a.side from private.push_addresses a where a.pair is not null
  union all select a.id, s.pair, s.side from private.push_addresses a join private.pair_sides s on s.who = a.person;
revoke all on private.push_ears from public, anon, authenticated, service_role;

/** What our server needs to send one. `seconds` is how long the push service may hold it for a device that is away: never into the night, a medicine only for a quarter of an hour, and a nudge for two hours. After that it is old, and waits in the app. */
create function private.to_send(address uuid, kind text, key text, name text, what text) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('address', a.id, 'kind', to_send.kind, 'key', to_send.key, 'endpoint', a.endpoint, 'p256dh', a.p256dh, 'auth', a.auth, 'language', a.language, 'link', a.pair is not null, 'name', to_send.name, 'what', to_send.what,
    'seconds', case to_send.kind when 'medicine' then 900 when 'workout' then least(1800, greatest(60, extract(epoch from time '21:00' - (clock_timestamp() at time zone a.zone)::time)::int)) when 'nudge' then least(7200, greatest(60, extract(epoch from time '21:00' - (clock_timestamp() at time zone a.zone)::time)::int)) else greatest(60, extract(epoch from time '21:00' - (clock_timestamp() at time zone a.zone)::time)::int) end)
  from private.push_addresses a where a.id = to_send.address
$$;
/** Awake, wants this kind, and hasn't asked for quiet. Medicines don't ask here: they come at any hour. */
create function private.may_hear(a private.push_addresses, kind text) returns boolean language sql stable security definer set search_path = '' as $$
  select kind = any (a.kinds) and private.awake(a.zone) and not exists (select 1 from private.push_people p where p.person = a.person and p.hold_until > now())
$$;

/** "Shall we move a little?" is not for somebody who was told to stop, until they have moved again. The other lines are. */
create function private.may_be_told(a private.push_addresses, what text) returns boolean language sql stable security definer set search_path = '' as $$
  select what not in ('go', 'kind') or not exists (select 1 from private.push_people p where p.person = a.person and private.is_still(p))
$$;

/** A nudge that was sent just now, to whoever may hear it now. At night nothing is claimed, so the morning's round finds it. */
create function public.push_nudge(nudge uuid) returns jsonb language sql volatile security definer set search_path = '' as $$
  with mine as (
    insert into private.push_sent (address, kind, key)
    select a.id, 'nudge', n.id::text from private.nudges n join private.push_ears e on e.pair = n.pair and e.side <> n.side join private.push_addresses a on a.id = e.address
    where n.id = push_nudge.nudge and n.seen_at is null and private.may_hear(a, 'nudge') and private.may_be_told(a, n.what)
    on conflict do nothing returning address, key
  )
  select coalesce(jsonb_agg(private.to_send(m.address, 'nudge', m.key, s.name, n.what)), '[]') from mine m join private.nudges n on n.id::text = m.key join private.pair_sides s on s.pair = n.pair and s.side = n.side
$$;

/**
 * Everything that is due, at most `most` of each sort. `on_time` says that this is called every minute; only then are workouts and medicines looked at, and never more than ten minutes late.
 * Nudges that came at night: only the newest is said, and the others count as said. Quiet days: once for each spell.
 */
create function public.push_due(on_time boolean, most int default 100) returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare all_of jsonb := '[]'; batch jsonb;
begin
  if on_time then
    with due as (
      select a.id, 'medicine' as kind, to_char(v.d + m.t::time, 'YYYY-MM-DD HH24:MI') as key
      from private.push_addresses a join private.push_people p on p.person = a.person cross join lateral (select clock_timestamp() at time zone a.zone as here) h
        cross join lateral unnest(p.medicine_at) as m (t) cross join lateral (values (h.here::date), (h.here::date - 1)) as v (d) -- Yesterday too: 23:55 is still due at 00:02.
      where 'medicine' = any (a.kinds) and h.here - (v.d + m.t::time) >= interval '0' and h.here - (v.d + m.t::time) < interval '10 minutes'
      union all
      select a.id, 'workout', to_char(h.here::date + p.workout_at::time, 'YYYY-MM-DD HH24:MI')
      from private.push_addresses a join private.push_people p on p.person = a.person cross join lateral (select clock_timestamp() at time zone a.zone as here, private.today_in(a.zone) as today) h
      where private.may_hear(a, 'workout') and not private.is_still(p) and extract(dow from h.here)::int = any (p.workout_days)
        and h.here - (h.here::date + p.workout_at::time) >= interval '0' and h.here - (h.here::date + p.workout_at::time) < interval '10 minutes'
        -- Not to somebody who has moved today or is resting. After three quiet days there is one message, `back`, and then none until they move.
        and p.moved_on is distinct from h.today and not h.today = any (p.rests) and h.today - greatest(p.began, p.moved_on) <= 14 and private.quiet_since(greatest(p.began, p.moved_on), h.today, p.rests) is null
    ), fresh as (select d.* from due d where not exists (select 1 from private.push_sent x where x.address = d.id and x.kind = d.kind and x.key = d.key) limit most),
    mine as (insert into private.push_sent (address, kind, key) select f.id, f.kind, f.key from fresh f on conflict do nothing returning address, kind, key)
    select coalesce(jsonb_agg(private.to_send(m.address, m.kind, m.key, null, null)), '[]') into batch from mine m;
    all_of := all_of || batch;
  end if;

  with mine as (
    insert into private.push_sent (address, kind, key)
    select a.id, 'nudge', n.id::text from private.nudges n join private.push_ears e on e.pair = n.pair and e.side <> n.side join private.push_addresses a on a.id = e.address
    where n.seen_at is null and n.made_at > now() - interval '36 hours' and private.may_hear(a, 'nudge') and private.may_be_told(a, n.what) and not exists (select 1 from private.push_sent x where x.address = a.id and x.kind = 'nudge' and x.key = n.id::text) limit most
    on conflict do nothing returning address, key
  ), newest as (select distinct on (m.address) m.address, m.key, n.pair, n.side, n.what from mine m join private.nudges n on n.id::text = m.key order by m.address, n.made_at desc, n.n desc)
  select coalesce(jsonb_agg(private.to_send(w.address, 'nudge', w.key, s.name, w.what)), '[]') into batch from newest w join private.pair_sides s on s.pair = w.pair and s.side = w.side;
  all_of := all_of || batch;

  with due as (
    select a.id, 'quiet' as kind, s.pair || ' ' || q.since as key, s.name
    from private.push_addresses a join private.push_ears e on e.address = a.id join private.pair_sides s on s.pair = e.pair and s.side <> e.side cross join lateral (select private.quiet_side(s) as since) q
    where private.may_hear(a, 'quiet') and s.shares and s.quiet_ok and q.since is not null
    union all
    select a.id, 'back', greatest(p.began, p.moved_on)::text, null from private.push_addresses a join private.push_people p on p.person = a.person
    where private.may_hear(a, 'back') and not private.is_still(p) and private.quiet_since(greatest(p.began, p.moved_on), private.today_in(a.zone), p.rests) is not null
  ), fresh as (select d.* from due d where not exists (select 1 from private.push_sent x where x.address = d.id and x.kind = d.kind and x.key = d.key) limit most),
  mine as (insert into private.push_sent (address, kind, key) select f.id, f.kind, f.key from fresh f on conflict do nothing returning address, kind, key)
  select coalesce(jsonb_agg(private.to_send(m.address, m.kind, m.key, f.name, null)), '[]') into batch from mine m join fresh f on f.id = m.address and f.kind = m.kind and f.key = m.key;
  return all_of || batch;
end $$;

/**
 * What became of each. `gone`: nobody lives there any more, so the address goes. `no`: refused for now, so the claim is given back and the next round may try again.
 * `later`: the push service is busy or broken. The claim is given back, and it isn't held against the address.
 * `lost`: no answer came. It may have arrived all the same, so it is not sent again.
 */
create function public.push_done(results jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare r jsonb; a uuid;
begin
  for r in select * from jsonb_array_elements(results) loop
    a := (r ->> 'address')::uuid;
    if r ->> 'how' = 'gone' then delete from private.push_addresses x where x.id = a;
    elsif r ->> 'how' = 'sent' then update private.push_addresses x set fails = 0 where x.id = a and x.fails > 0;
    else
      if r ->> 'how' <> 'later' then update private.push_addresses x set fails = x.fails + 1 where x.id = a; end if;
      if r ->> 'how' in ('no', 'later') then delete from private.push_sent s where s.address = a and s.kind = r ->> 'kind' and s.key = r ->> 'key'; end if;
      delete from private.push_addresses x where x.id = a and x.fails >= 20;
    end if;
  end loop;
end $$;

-- The quiet after a danger sign goes along to their other devices, as two marks: until when, and never why.

/** As before, and two more kinds of mark. The strict shape of each thing, copied from SHAPES in packages/store/src/items.ts. A test compares the two. */
create or replace function private.shared_shape(kind text, id text) returns jsonb language sql immutable set search_path = '' as $$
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
    "mark": {"type":"object","properties":{"kind":{"type":"string","enum":["today_over","no_weight_goals","quiet","still"]},"until":{"anyOf":[{"type":"string","maxLength":40},{"type":"null"}]},"moved":{"type":"string","maxLength":40}},"required":["kind","until"],"additionalProperties":false},
    "fact": {"type":"object","properties":{"id":{"type":"string","maxLength":40},"realm":{"type":"string","enum":["home","move","food","health"]},"kind":{"type":"string","enum":["pain","injury","allergy","condition","medicine","like","dislike","habit","worked"]},"fact":{"type":"string","minLength":1,"maxLength":200},"words":{"anyOf":[{"type":"string","maxLength":500},{"type":"null"}]},"state":{"type":"string","enum":["asked","kept","replaced"]},"replaces":{"anyOf":[{"type":"string","maxLength":40},{"type":"null"}]},"made_at":{"type":"string","maxLength":40},"last_used":{"anyOf":[{"type":"string","maxLength":40},{"type":"null"}]},"until":{"anyOf":[{"type":"string","maxLength":40},{"type":"null"}]}},"required":["id","realm","kind","fact","words","state","replaces","made_at","last_used","until"],"additionalProperties":false},
    "day": {"maxItems":60,"type":"array","items":{"type":"object","properties":{"id":{"type":"string","maxLength":40},"day":{"type":"string","maxLength":40},"slot":{"type":"string","minLength":1},"kind":{"type":"string","minLength":1},"what":{"type":"string","minLength":1},"why":{"type":"array","items":{"type":"string"}},"state":{"type":"string","enum":["to_do","done","moved","let_go"]},"entry_id":{"anyOf":[{"type":"string","maxLength":40},{"type":"null"}]}},"required":["id","day","slot","kind","what","why","state","entry_id"],"additionalProperties":false}},
    "meal": {"type":"object","properties":{"day":{"type":"string","maxLength":40},"slot":{"type":"string","enum":["breakfast","lunch","snack","dinner"]},"parts":{"minItems":1,"type":"array","items":{"type":"object","properties":{"dish":{"type":"string","minLength":1},"n":{"type":"integer","exclusiveMinimum":0,"maximum":9007199254740991}},"required":["dish","n"],"additionalProperties":false}},"tried":{"type":"array","items":{"type":"string"}},"entry_id":{"anyOf":[{"type":"string","maxLength":40},{"type":"null"}]}},"required":["day","slot","parts","entry_id"],"additionalProperties":false},
    "idea": {"type":"object","properties":{"id":{"type":"string","maxLength":40},"day":{"type":"string","maxLength":40},"from":{"type":"string","enum":["move","food","mind","health"]},"round":{"anyOf":[{"type":"number","const":1},{"type":"number","const":2}]},"words":{"type":"string","maxLength":400},"change":{"type":"object","properties":{"on":{"type":"string","enum":["set","move","meal","breath","sleep"]},"do":{"type":"string","enum":["add","remove","swap","shift","lighten"]},"what":{"type":"string"},"to":{"type":"string"}},"required":["on","do","what"],"additionalProperties":false},"why":{"type":"array","items":{"type":"string"}},"outcome":{"type":"string","enum":["taken","trimmed","dropped"]},"rule":{"type":["string","null"]}},"required":["id","day","from","round","words","change","why","outcome","rule"],"additionalProperties":false},
    "council": {"maxItems":400,"type":"array","items":{"type":"string"}},
    "asked": {"maxItems":20,"type":"array","items":{"type":"string"}}
  }$json$::jsonb as all_of) as s
$$;

-- What goes along with the rest of the record.

/** Taking back the yes for health data ends the notifications too. */
create function private.stop_push() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  delete from private.push_addresses a where a.person = new.person_id;
  delete from private.push_people p where p.person = new.person_id;
  return null;
end $$;
create trigger stop_push after update of withdrawn_at on public.consents for each row when (new.what = 'health' and new.withdrawn_at is not null) execute function private.stop_push();

/** As before, and the notifications. The keys of a device stay out of the download: whoever has them could write to it. */
create or replace function private.more_of(me uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'buddy', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'side', s.side, 'state', p.state, 'name', s.name, 'shares', s.shares, 'shows', to_jsonb(s.shows), 'quiet_ok', s.quiet_ok, 'plan', to_jsonb(s.plan), 'last', s.last, 'until', p.until, 'made_at', p.made_at))
      from private.pair_sides s join private.pairs p on p.id = s.pair where s.who = more_of.me), '[]'),
    'buddy_days', coalesce((select jsonb_agg(jsonb_build_object('day', d.day, 'what', d.what) order by d.day) from private.pair_days d join private.pair_sides s on s.pair = d.pair and s.side = d.side where s.who = more_of.me), '[]'),
    'buddy_nudges', coalesce((select jsonb_agg(jsonb_build_object('id', n.id, 'what', n.what, 'day', n.day, 'sent', n.side = s.side, 'made_at', n.made_at) order by n.made_at) from private.nudges n join private.pair_sides s on s.pair = n.pair where s.who = more_of.me), '[]'),
    'notifications', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'kinds', to_jsonb(a.kinds), 'language', a.language, 'zone', a.zone, 'made_at', a.made_at) order by a.made_at) from private.push_addresses a where a.person = more_of.me), '[]'),
    'notifications_when', coalesce((select jsonb_agg(jsonb_build_object('workout_at', p.workout_at, 'workout_days', to_jsonb(p.workout_days), 'medicine_at', to_jsonb(p.medicine_at), 'moved_on', p.moved_on, 'rests', to_jsonb(p.rests), 'hold_until', p.hold_until, 'still_since', p.still_since, 'moved_again', p.moved_again)) from private.push_people p where p.person = more_of.me), '[]'))
$$;
/** As before, and what was sent a month ago. By then no spell of quiet days is spoken of any more. */
create or replace function private.tidy_pairs() returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.end_pair(p.id, 'time') from private.pairs p where p.state <> 'over' and p.until <= now();
  delete from private.pairs p where p.state = 'over' and p.over_at < now() - interval '7 days';
  delete from private.nudges n where n.made_at < now() - interval '14 days';
  delete from private.pair_days d where d.day < current_date - 15 and d.day <> coalesce((select max(m.day) from private.pair_days m where m.pair = d.pair and m.side = d.side and m.what = 'moved'), '-infinity');
  delete from private.push_sent s where s.at < now() - interval '30 days';
  delete from private.push_people p where not exists (select 1 from private.push_addresses a where a.person = p.person) and coalesce(p.hold_until, '-infinity') < now() and coalesce(p.still_since, '-infinity') < current_date - 30;
  update private.push_people p set still_since = null, moved_again = null where p.moved_again < current_date - 60;
end $$;

revoke execute on all functions in schema private from public;
revoke execute on function private.is_still(private.push_people), private.awake(text), private.keep_address(uuid, uuid, text, text, text, text, text[], text, text, int), private.zone_of(uuid), private.link_was_taken(), private.to_send(uuid, text, text, text, text), private.may_hear(private.push_addresses, text), private.may_be_told(private.push_addresses, text), private.stop_push() from anon, authenticated, service_role;
revoke execute on function public.push_look(text), public.push_on(text, text, text, text[], text, text), public.push_off(text), public.push_times(jsonb, text[]), public.push_days(jsonb), public.push_hold(text) from public, anon, service_role;
grant execute on function public.push_look(text), public.push_on(text, text, text, text[], text, text), public.push_off(text), public.push_times(jsonb, text[]), public.push_days(jsonb), public.push_hold(text) to authenticated;
revoke execute on function public.link_push(text, text, boolean), public.link_push_on(text, text, text, text, text[], text, text), public.push_nudge(uuid), public.push_due(boolean, int), public.push_done(jsonb) from public, anon, authenticated;
grant execute on function public.link_push(text, text, boolean), public.link_push_on(text, text, text, text, text[], text, text), public.push_nudge(uuid), public.push_due(boolean, int), public.push_done(jsonb) to service_role;
