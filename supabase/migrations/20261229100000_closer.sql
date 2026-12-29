-- A closer buddy: somebody you really trust may see a little more of today. Your workout, which meals are written down, how long you slept, and how many medicines are taken. Each one only after its own tick.
-- A tick for one of the four belongs to the person who has said yes, and to nobody after them. So the four are only ever ticked while somebody is there, and a new link, or a new yes, begins with all of them off.
-- What is shown of it lies in one field beside the days, for one day, and is written over. It is no history. Never in it: a weight, a reading, a mood, a pain, a danger sign, or what a medicine is called.
-- Without a tick, whatever either of the two is shown is letter for letter what it was before this file, so the version that is live now goes on as it is. Running it twice does no harm.

alter table private.pair_sides add column if not exists closer jsonb not null default '{}';

/** One part of it, in its strict shape: ids and small numbers, never words. Whatever has anything else in it isn't kept. */
create or replace function private.fits_closer(part text, what jsonb) returns boolean language sql immutable set search_path = '' as $$
  select coalesce(case part
    when 'day' then jsonb_typeof(what) = 'string' and what #>> '{}' ~ '^\d{4}-\d\d-\d\d$'
    -- `on_until`: a second on the clock. It is going on now until then, unless the device says so again.
    when 'workout' then jsonb_typeof(what) = 'object' and what - array['moves', 'minutes', 'reps', 'on_until'] = '{}' and jsonb_typeof(what -> 'moves') = 'array' and jsonb_array_length(what -> 'moves') <= 12
      and not exists (select 1 from jsonb_array_elements(what -> 'moves') m where jsonb_typeof(m) <> 'string' or m #>> '{}' !~ '^[a-z0-9_]{1,60}$')
      and what ->> 'minutes' ~ '^\d{1,4}$' and what ->> 'reps' ~ '^\d{1,5}$' and coalesce(what ->> 'on_until' ~ '^\d{1,12}$', true)
    when 'meals' then jsonb_typeof(what) = 'object' and what - array['breakfast', 'lunch', 'snack', 'dinner'] = '{}' and not exists (select 1 from jsonb_each(what) m where jsonb_typeof(m.value) <> 'array')
      and 12 >= (select count(*) from jsonb_each(what) m, jsonb_array_elements(m.value) d)
      and not exists (select 1 from jsonb_each(what) m, jsonb_array_elements(m.value) d where jsonb_typeof(d) <> 'string' or d #>> '{}' !~ '^[a-z0-9_]{1,60}$')
    when 'sleep' then jsonb_typeof(what) = 'number' and what #>> '{}' ~ '^\d{1,2}(\.[05])?$' and (what #>> '{}')::numeric between 0 and 24
    -- Two small numbers, and nothing about which one, when, or what for.
    when 'meds' then jsonb_typeof(what) = 'object' and what - array['taken', 'of'] = '{}' and what ->> 'taken' ~ '^\d{1,2}$' and what ->> 'of' ~ '^\d{1,2}$' and (what ->> 'of')::int > 0 and (what ->> 'taken')::int <= (what ->> 'of')::int
    else false end, false)
$$;
/** Only what is ticked, and nothing at all when none of it is left. */
create or replace function private.only_ticked(closer jsonb, shows text[]) returns jsonb language sql immutable set search_path = '' as $$
  select case when bool_or(e.key <> 'day') then jsonb_object_agg(e.key, e.value) else '{}' end from jsonb_each(only_ticked.closer) e where e.key = 'day' or e.key = any (only_ticked.shows)
$$;
/** The table holds to it itself, whoever writes: a part that isn't ticked, or isn't in its shape, can't be there, and nothing is there without its day. */
create or replace function private.is_closer(closer jsonb, shows text[]) returns boolean language sql immutable set search_path = '' as $$
  select jsonb_typeof(is_closer.closer) = 'object' and (is_closer.closer = '{}' or is_closer.closer ? 'day')
    and not exists (select 1 from jsonb_each(is_closer.closer) e where not private.fits_closer(e.key, e.value) or not (e.key = 'day' or e.key = any (is_closer.shows)))
$$;

/** The same ticks without the four. */
create or replace function private.without_closer(shows text[]) returns text[] language sql immutable set search_path = '' as $$
  select array(select x from unnest(without_closer.shows) with ordinality u (x, n) where x <> all (array['workout', 'meals', 'sleep', 'meds']) order by n)
$$;

alter table private.pair_sides drop constraint if exists pair_sides_shows_check;
alter table private.pair_sides add constraint pair_sides_shows_check check (shows <@ array['week', 'plan', 'last', 'cheers', 'workout', 'meals', 'sleep', 'meds']);
alter table private.pair_sides drop constraint if exists only_the_closer_that_is_shown;
alter table private.pair_sides add constraint only_the_closer_that_is_shown check (private.is_closer(closer, shows));
alter table private.nudges drop constraint if exists nudges_what_check;
alter table private.nudges add constraint nudges_what_check check (what in ('go', 'proud', 'here', 'rest', 'kind', 'thanks', 'eat', 'tonight'));

/** While nobody has said yes the four can't be ticked, and nothing of them can lie here, whoever writes: not in an invitation, not by whoever takes one, and not after a new link. */
create or replace function private.closer_after_yes() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from private.pairs p where p.id = new.pair and p.state = 'on') then new.shows := private.without_closer(new.shows); new.closer := '{}'; end if;
  return new;
end $$;
create or replace trigger closer_after_yes before insert or update on private.pair_sides for each row when (new.shows && array['workout', 'meals', 'sleep', 'meds'] or new.closer <> '{}') execute function private.closer_after_yes();
/** As before. And whoever says yes, by the link or with an account, finds the four off, whatever was ticked for somebody before them. */
create or replace function private.begin_pair(pair uuid) returns void language sql security definer set search_path = '' as $$
  update private.pair_sides s set shows = private.without_closer(s.shows), closer = '{}' where s.pair = begin_pair.pair and exists (select 1 from private.pairs p where p.id = begin_pair.pair and p.state = 'asked');
  update private.pairs p set state = 'on', yes_at = now(), until = now() + interval '180 days' where p.id = begin_pair.pair and p.state = 'asked';
  update private.pair_sides s set since = private.today_in(s.zone) where s.pair = begin_pair.pair and s.shares and s.since is null;
$$;

/**
 * As before, and the four. Each is there only while it is ticked, and is empty when nothing is written down yet. Yesterday's is not shown, whether or not anything new came in.
 * "Going on now" is said only as long as the device says so again: a workout that ended in any way is simply not going on any more.
 */
create or replace function private.shown(of_pair uuid, of_side text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare s private.pair_sides; today date; seen jsonb; part text; what jsonb;
begin
  select * into s from private.pair_sides x where x.pair = of_pair and x.side = of_side;
  if not found or not s.shares then return null; end if;
  today := private.today_in(s.zone);
  seen := jsonb_build_object('name', s.name, 'day', today,
    'today', coalesce((select d.what from private.pair_days d where d.pair = s.pair and d.side = s.side and d.day = today), 'not_yet'),
    'quiet', s.quiet_ok and private.quiet_side(s) is not null);
  if 'week' = any (s.shows) then
    seen := seen || jsonb_build_object('week', coalesce((select jsonb_agg(jsonb_build_object('day', d.day, 'what', d.what) order by d.day) from private.pair_days d where d.pair = s.pair and d.side = s.side and d.day between today - 6 and today), '[]'));
  end if;
  if 'plan' = any (s.shows) then seen := seen || jsonb_build_object('plan', coalesce((select jsonb_agg(distinct x.d order by x.d) from unnest(s.plan) as x (d) where x.d between today and today + 6), '[]')); end if;
  if 'last' = any (s.shows) then seen := seen || jsonb_build_object('last', s.last); end if;
  if 'cheers' = any (s.shows) then seen := seen || jsonb_build_object('cheers', (select count(*) from private.nudges n where n.pair = s.pair and n.side <> s.side and n.day > today - 7)); end if;
  foreach part in array array['workout', 'meals', 'sleep', 'meds'] loop
    if part = any (s.shows) then
      what := case when s.closer ->> 'day' = today::text then s.closer -> part end;
      if part = 'workout' and what is not null then what := (what - 'on_until') || jsonb_build_object('on', coalesce((what ->> 'on_until')::bigint > extract(epoch from clock_timestamp()), false)); end if;
      seen := seen || jsonb_build_object(part, what);
    end if;
  end loop;
  return seen;
end $$;

/**
 * As before. What is switched off is wiped with it, the four as well.
 * `tick` names one thing, and puts it in or takes it out of what stands here now. That is the only way one of the four is ever switched on, and only for the very yes the person had in front of them:
 * `yes` is the `until` of the pair as their page shows it, and every yes gives it a new one. So nothing of the four can be ticked before somebody is there, or for the one who comes after.
 * `shows` is a whole list, as pages from before this file send it. An old page may have an old list, so it can take one of the four out, and never bring one in.
 */
create or replace function public.change_buddy(changes jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare s private.pair_sides := private.my_side(); show_days boolean; one text := changes #>> '{tick,show}'; four text[] := array['workout', 'meals', 'sleep', 'meds'];
begin
  if s.pair is null then return '{"no": "none"}'; end if;
  show_days := s.side = 'person' or coalesce((changes ->> 'shares')::boolean, s.shares);
  if show_days and not s.shares then perform private.must_agree(); end if;
  if changes ? 'tick' and (changes ? 'shows' or not coalesce(one = any (array['week', 'plan', 'last', 'cheers'] || four), false) or jsonb_typeof(changes #> '{tick,on}') is distinct from 'boolean'
    or (one = any (four) and changes #> '{tick,on}' = 'true' and not exists (select 1 from private.pairs p where p.id = s.pair and p.state = 'on' and p.until = (changes ->> 'yes')::timestamptz))) then return '{"no": "none"}'; end if;
  if changes ->> 'me' <> s.name and exists (select 1 from private.pairs p where p.id = s.pair and p.yes_at is not null) then
    if s.named_at > now() - interval '1 day' then return '{"no": "enough"}'; end if;
    s.named_at := now();
  end if;
  s.name := coalesce(changes ->> 'me', s.name);
  s.shows := case when not show_days then '{}'
    when changes ? 'tick' then array(select x from unnest(array['week', 'plan', 'last', 'cheers'] || four) with ordinality u (x, n) where case when x = one then changes #> '{tick,on}' = 'true' else x = any (s.shows) end order by n)
    when changes ? 'shows' then array(select x from jsonb_array_elements_text(changes -> 'shows') with ordinality u (x, n) where x <> all (four) or x = any (s.shows) order by n) else s.shows end;
  update private.pair_sides x set name = s.name, named_at = s.named_at, shares = show_days, shows = s.shows, quiet_ok = show_days and coalesce((changes ->> 'quiet_ok')::boolean, s.quiet_ok),
    since = case when not show_days then null when s.shares then s.since else private.today_in(s.zone) end,
    plan = case when 'plan' = any (s.shows) then s.plan else '{}' end, last = case when 'last' = any (s.shows) then s.last end, closer = private.only_ticked(s.closer, s.shows)
  where x.pair = s.pair and x.side = s.side;
  if not show_days then delete from private.pair_days d where d.pair = s.pair and d.side = s.side; end if;
  return '{"ok": true}';
end $$;

/**
 * As before, and the four of today in the place of what stood there. Taken only for the person's own today, only what is ticked, and only once somebody has said yes: until then nothing of it is written down at all.
 * A device that says nothing about them leaves today's alone, and takes yesterday's away. Today's is what is today where they were and where they are now, so a device further west can't turn yesterday back into today.
 */
create or replace function public.show_buddy(news jsonb) returns boolean language plpgsql security definer set search_path = '' as $$
declare s private.pair_sides := private.my_side(); was text := s.zone; today date; more jsonb := '{}';
begin
  if s.pair is null or not s.shares then return false; end if;
  perform private.must_agree();
  if private.is_zone(news ->> 'zone') then s.zone := news ->> 'zone'; end if;
  today := private.today_in(s.zone);
  delete from private.pair_days d where d.pair = s.pair and d.side = s.side and d.day >= today - 6;
  insert into private.pair_days (pair, side, day, what)
  select distinct on ((x ->> 'day')::date) s.pair, s.side, (x ->> 'day')::date, x ->> 'what' from jsonb_array_elements(news -> 'days') as x
  where (x ->> 'day')::date between today - 6 and today + case x ->> 'what' when 'rest' then 7 else 0 end order by (x ->> 'day')::date, x ->> 'what';
  -- Older days go. The last movement stays, because quiet days are counted from it, and so do the rests of two weeks, because those aren't quiet.
  delete from private.pair_days d where d.pair = s.pair and d.side = s.side and d.day < today - case d.what when 'rest' then 14 else 6 end
    and d.day <> coalesce((select max(m.day) from private.pair_days m where m.pair = s.pair and m.side = s.side and m.what = 'moved'), '-infinity');
  if exists (select 1 from private.pairs p where p.id = s.pair and p.state = 'on') then
    if jsonb_typeof(news -> 'closer') = 'object' then
      if news #>> '{closer,day}' = today::text then
        select coalesce(jsonb_object_agg(e.key, case when e.key = 'workout' then (e.value - 'on') || jsonb_build_object('on_until', case when e.value -> 'on' = 'true' then floor(extract(epoch from clock_timestamp()))::bigint + 600 end) else e.value end), '{}')
          into more from jsonb_each(news -> 'closer') e where jsonb_typeof(e.value) <> 'null';
      end if;
    elsif s.closer ->> 'day' = today::text and today = private.today_in(was) then more := s.closer;
    end if;
  end if;
  update private.pair_sides x set zone = s.zone,
    plan = case when 'plan' = any (s.shows) and news ? 'plan' then array(select distinct p.d::date from jsonb_array_elements_text(news -> 'plan') as p (d) where p.d::date between today and today + 6) else x.plan end,
    last = case when 'last' = any (s.shows) and news ? 'last' then news ->> 'last' else x.last end, closer = private.only_ticked(more, s.shows)
  where x.pair = s.pair and x.side = s.side;
  return true;
end $$;

/** As before, and two more lines: "Have you eaten?" and "Shall we move together tonight?" Either of the two may send them once somebody has said yes. They aren't in the list the pages get from here, because whatever is live now doesn't know them. */
create or replace function private.send_nudge(pair uuid, side text, what text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare today date := private.pair_day(send_nudge.pair); had int; made uuid; may text[] := private.may_send(send_nudge.pair, send_nudge.side);
begin
  if not coalesce(send_nudge.what = any (case when cardinality(may) > 0 then may || array['eat', 'tonight'] end), false) then return '{"no": "none"}'; end if;
  select count(*) into had from private.nudges n where n.pair = send_nudge.pair and n.side = send_nudge.side and n.day = today;
  if had >= 3 then return '{"no": "enough"}'; end if;
  insert into private.nudges (pair, side, what, day, n) values (send_nudge.pair, send_nudge.side, send_nudge.what, today, had + 1) returning id into made;
  return jsonb_build_object('id', made);
end $$;
/** As before. "Shall we move together tonight?" is about moving too, so it waits like "Shall we move a little?" for somebody who was told to stop. */
create or replace function private.may_be_told(a private.push_addresses, what text) returns boolean language sql stable security definer set search_path = '' as $$
  select what not in ('go', 'kind', 'tonight') or not exists (select 1 from private.push_people p where p.person = a.person and private.is_still(p))
$$;

/** As before: taking back the yes for health data ends the showing too, and wipes the four. */
create or replace function private.stop_showing() returns trigger language plpgsql security definer set search_path = '' as $$
declare s private.pair_sides;
begin
  select * into s from private.pair_sides x where x.who = new.person_id;
  if s.side = 'person' then perform private.end_pair(s.pair, 'person');
  elsif s.shares then
    update private.pair_sides x set shares = false, shows = '{}', quiet_ok = false, since = null, plan = '{}', last = null, closer = '{}' where x.pair = s.pair and x.side = s.side;
    delete from private.pair_days d where d.pair = s.pair and d.side = s.side;
  end if;
  return null;
end $$;
/** As before: a friend with another phone says yes again first. Nobody can tell whether it is the same friend, so the four are taken back with the old key, and wiped. */
create or replace function private.key_was_replaced() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  delete from private.push_addresses a where a.pair = new.id and a.side = 'buddy';
  delete from private.together t where t.pair = new.id;
  update private.pair_sides s set shows = private.without_closer(s.shows), closer = '{}' where s.pair = new.id;
  return null;
end $$;

/** As before, and the four of today in the download. */
create or replace function private.more_of(me uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'buddy', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'side', s.side, 'state', p.state, 'name', s.name, 'shares', s.shares, 'shows', to_jsonb(s.shows), 'quiet_ok', s.quiet_ok, 'plan', to_jsonb(s.plan), 'last', s.last, 'closer', s.closer, 'until', p.until, 'made_at', p.made_at))
      from private.pair_sides s join private.pairs p on p.id = s.pair where s.who = more_of.me), '[]'),
    'buddy_days', coalesce((select jsonb_agg(jsonb_build_object('day', d.day, 'what', d.what) order by d.day) from private.pair_days d join private.pair_sides s on s.pair = d.pair and s.side = d.side where s.who = more_of.me), '[]'),
    'buddy_nudges', coalesce((select jsonb_agg(jsonb_build_object('id', n.id, 'what', n.what, 'day', n.day, 'sent', n.side = s.side, 'made_at', n.made_at) order by n.made_at) from private.nudges n join private.pair_sides s on s.pair = n.pair where s.who = more_of.me), '[]'),
    'notifications', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'kinds', to_jsonb(a.kinds), 'language', a.language, 'zone', a.zone, 'made_at', a.made_at) order by a.made_at) from private.push_addresses a where a.person = more_of.me), '[]'),
    'notifications_when', coalesce((select jsonb_agg(jsonb_build_object('workout_at', p.workout_at, 'workout_days', to_jsonb(p.workout_days), 'medicine_at', to_jsonb(p.medicine_at), 'moved_on', p.moved_on, 'rests', to_jsonb(p.rests), 'hold_until', p.hold_until, 'still_since', p.still_since, 'moved_again', p.moved_again)) from private.push_people p where p.person = more_of.me), '[]'),
    'reminder_calls', coalesce((select jsonb_agg(jsonb_build_object('at', r.at, 'zone', r.zone, 'language', r.language, 'yes_at', r.yes_at)) from private.ring_people r where r.person = more_of.me), '[]'),
    'reminder_calls_made', coalesce((select jsonb_agg(jsonb_build_object('day', c.day, 'how', c.how, 'made_at', c.made_at) order by c.day) from private.ring_calls c where c.person = more_of.me), '[]'))
$$;
/** As before, and the four of a day that is over. Nobody sees them any more by then. */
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
  update private.pair_sides s set closer = '{}' where s.closer <> '{}' and s.closer ->> 'day' <> private.today_in(s.zone)::text;
end $$;

revoke execute on all functions in schema private from public;
revoke execute on function private.fits_closer(text, jsonb), private.only_ticked(jsonb, text[]), private.is_closer(jsonb, text[]), private.without_closer(text[]), private.closer_after_yes(), private.begin_pair(uuid), private.shown(uuid, text), private.send_nudge(uuid, text, text), private.may_be_told(private.push_addresses, text), private.stop_showing(), private.key_was_replaced(), private.more_of(uuid), private.tidy_pairs() from public, anon, authenticated, service_role;
revoke execute on function public.change_buddy(jsonb), public.show_buddy(jsonb) from public, anon, service_role;
grant execute on function public.change_buddy(jsonb), public.show_buddy(jsonb) to authenticated;
