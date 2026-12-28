-- A reminder by telephone: once a day, at a time the person chose, after a yes of its own.
-- There is no place for a telephone number here, on purpose. As long as there is none, nothing that reads this could call anybody.

create table private.ring_people (
  person uuid primary key references auth.users (id) on delete cascade,
  at text not null check (private.are_times(array[at]) and at between '08:00' and '20:59'),
  zone text not null check (private.is_zone(zone)),
  language text not null check (language in ('en', 'hi', 'bn', 'ta', 'te', 'mr', 'gu', 'kn', 'ml', 'od')),
  -- The yes. Stopping deletes the whole row, so there is no "off" that somebody could read as "on".
  yes_at timestamptz not null default clock_timestamp()
);
-- One row for a person and a day, made before a call goes out. That is the daily limit, and the reason why no call can go out twice.
create table private.ring_calls (
  id uuid not null unique default gen_random_uuid(),
  person uuid not null references auth.users (id) on delete cascade,
  day date not null,
  -- Null while a call is out. `spared` is a day on which none is wanted. Why not is written nowhere: they moved, they rest, or something hurt.
  how text check (how in ('talked', 'not_today', 'stop', 'no_answer', 'lost', 'spared')),
  made_at timestamptz not null default clock_timestamp(),
  primary key (person, day)
);
alter table private.ring_people enable row level security;
alter table private.ring_calls enable row level security;
revoke all on private.ring_people, private.ring_calls from public, anon, authenticated, service_role;

create function public.ring_look() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  return jsonb_build_object('on', (select jsonb_build_object('at', p.at, 'language', p.language) from private.ring_people p where p.person = private.me()));
end $$;
create function public.ring_on(at text, zone text, language text) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.must_agree();
  insert into private.ring_people as p (person, at, zone, language) values (private.me(), ring_on.at, ring_on.zone, ring_on.language)
    on conflict (person) do update set at = excluded.at, zone = excluded.zone, language = excluded.language, yes_at = clock_timestamp();
end $$;
/** Needs nothing but who they are. A call that is out right now is the last one. */
create function public.ring_off() returns void language plpgsql security definer set search_path = '' as $$
begin
  delete from private.ring_people p where p.person = private.me();
  update private.ring_calls c set how = 'stop' where c.person = private.me() and c.how is null;
end $$;
/** No call today. */
create function public.ring_spare() returns void language sql security definer set search_path = '' as $$
  insert into private.ring_calls (person, day, how) select p.person, (clock_timestamp() at time zone p.zone)::date, 'spared' from private.ring_people p where p.person = private.me() on conflict do nothing
$$;

/**
 * Who is to be called now, each written down as called before anybody hears of it. For our server only.
 * A call whose end never came back may have ended with "stop calling me". So whoever it was isn't called again until they say yes once more.
 */
create function public.ring_due(most int default 20) returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare batch jsonb;
begin
  with late as (update private.ring_calls c set how = 'lost' where c.how is null and c.made_at < clock_timestamp() - interval '1 hour' returning c.person, c.made_at)
    delete from private.ring_people p using late l where l.person = p.person and p.yes_at < l.made_at;
  with due as (
    select p.person, h.here::date as day from private.ring_people p cross join lateral (select clock_timestamp() at time zone p.zone as here) h
    where private.awake(p.zone) and h.here - (h.here::date + p.at::time) >= interval '0' and h.here - (h.here::date + p.at::time) < interval '10 minutes'
      -- A yes at five past six for six o'clock is for tomorrow.
      and p.yes_at at time zone p.zone <= h.here::date + p.at::time
      -- Nobody is called in the quiet after a danger sign, also when the word to stop the calls got lost, or another device said yes to them.
      and not exists (select 1 from private.push_people q where q.person = p.person and (q.hold_until > clock_timestamp() or private.is_still(q)))
      -- One a day, also for somebody whose day jumps because they travel. And none while another is still out.
      and not exists (select 1 from private.ring_calls c where c.person = p.person and (c.day = h.here::date or c.how is null or (c.how <> 'spared' and c.made_at > clock_timestamp() - interval '20 hours')))
    limit most
  ), mine as (insert into private.ring_calls (person, day) select d.person, d.day from due d on conflict do nothing returning id, person)
  select coalesce(jsonb_agg(jsonb_build_object('call', m.id, 'language', p.language)), '[]') into batch from mine m join private.ring_people p on p.person = m.person;
  return batch;
end $$;
/** How it ended. "Stop" always counts, however late or often it comes. Three days with no answer end it as well. */
create function public.ring_done(call uuid, how text) returns void language plpgsql security definer set search_path = '' as $$
declare whose uuid;
begin
  if ring_done.how not in ('talked', 'not_today', 'stop', 'no_answer', 'lost') then raise exception 'No call ends like that.' using errcode = 'check_violation'; end if;
  select c.person into whose from private.ring_calls c where c.id = ring_done.call;
  if whose is null then return; end if;
  update private.ring_calls c set how = ring_done.how where c.id = ring_done.call and (c.how is null or ring_done.how = 'stop');
  if ring_done.how = 'stop' or (select count(*) = 3 and bool_and(l.how = 'no_answer') from (select c.how from private.ring_calls c where c.person = whose and c.how <> 'spared' order by c.day desc limit 3) l) then
    delete from private.ring_people p where p.person = whose;
  end if;
end $$;

/** Whoever takes back the yes for their health data isn't called any more either. */
create function private.stop_ring() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  delete from private.ring_people p where p.person = new.person_id;
  delete from private.ring_calls c where c.person = new.person_id;
  return null;
end $$;
create trigger stop_ring after update of withdrawn_at on public.consents for each row when (new.what = 'health' and new.withdrawn_at is not null) execute function private.stop_ring();

/** As before, and the reminder calls. */
create or replace function private.more_of(me uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'buddy', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'side', s.side, 'state', p.state, 'name', s.name, 'shares', s.shares, 'shows', to_jsonb(s.shows), 'quiet_ok', s.quiet_ok, 'plan', to_jsonb(s.plan), 'last', s.last, 'until', p.until, 'made_at', p.made_at))
      from private.pair_sides s join private.pairs p on p.id = s.pair where s.who = more_of.me), '[]'),
    'buddy_days', coalesce((select jsonb_agg(jsonb_build_object('day', d.day, 'what', d.what) order by d.day) from private.pair_days d join private.pair_sides s on s.pair = d.pair and s.side = d.side where s.who = more_of.me), '[]'),
    'buddy_nudges', coalesce((select jsonb_agg(jsonb_build_object('id', n.id, 'what', n.what, 'day', n.day, 'sent', n.side = s.side, 'made_at', n.made_at) order by n.made_at) from private.nudges n join private.pair_sides s on s.pair = n.pair where s.who = more_of.me), '[]'),
    'notifications', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'kinds', to_jsonb(a.kinds), 'language', a.language, 'zone', a.zone, 'made_at', a.made_at) order by a.made_at) from private.push_addresses a where a.person = more_of.me), '[]'),
    'notifications_when', coalesce((select jsonb_agg(jsonb_build_object('workout_at', p.workout_at, 'workout_days', to_jsonb(p.workout_days), 'medicine_at', to_jsonb(p.medicine_at), 'moved_on', p.moved_on, 'rests', to_jsonb(p.rests), 'hold_until', p.hold_until, 'still_since', p.still_since, 'moved_again', p.moved_again)) from private.push_people p where p.person = more_of.me), '[]'),
    'reminder_calls', coalesce((select jsonb_agg(jsonb_build_object('at', r.at, 'zone', r.zone, 'language', r.language, 'yes_at', r.yes_at)) from private.ring_people r where r.person = more_of.me), '[]'),
    'reminder_calls_made', coalesce((select jsonb_agg(jsonb_build_object('day', c.day, 'how', c.how, 'made_at', c.made_at) order by c.day) from private.ring_calls c where c.person = more_of.me), '[]'))
$$;
/** As before, and the calls of a month ago. */
create or replace function private.tidy_pairs() returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.end_pair(p.id, 'time') from private.pairs p where p.state <> 'over' and p.until <= now();
  delete from private.pairs p where p.state = 'over' and p.over_at < now() - interval '7 days';
  delete from private.nudges n where n.made_at < now() - interval '14 days';
  delete from private.pair_days d where d.day < current_date - 15 and d.day <> coalesce((select max(m.day) from private.pair_days m where m.pair = d.pair and m.side = d.side and m.what = 'moved'), '-infinity');
  delete from private.push_sent s where s.at < now() - interval '30 days';
  -- Whoever is only called has no address, and the quiet counts for them too.
  delete from private.push_people p where not exists (select 1 from private.push_addresses a where a.person = p.person) and not exists (select 1 from private.ring_people r where r.person = p.person) and coalesce(p.hold_until, '-infinity') < now() and coalesce(p.still_since, '-infinity') < current_date - 30;
  update private.push_people p set still_since = null, moved_again = null where p.moved_again < current_date - 60;
  delete from private.together t where t.here_at < now() - interval '1 day';
  delete from private.ring_calls c where c.made_at < now() - interval '30 days';
end $$;

revoke execute on all functions in schema private from public;
revoke execute on function private.stop_ring(), private.tidy_pairs(), private.more_of(uuid) from anon, authenticated, service_role;
revoke execute on function public.ring_look(), public.ring_on(text, text, text), public.ring_off(), public.ring_spare() from public, anon, service_role;
grant execute on function public.ring_look(), public.ring_on(text, text, text), public.ring_off(), public.ring_spare() to authenticated;
revoke execute on function public.ring_due(int), public.ring_done(uuid, text) from public, anon, authenticated;
grant execute on function public.ring_due(int), public.ring_done(uuid, text) to service_role;
