-- Moving together: you and your buddy, the same three minutes.
-- It holds four times for each side and nothing else: heard from, ready, and when it starts. Never what was done, or how it went.

create table private.together (
  pair uuid not null,
  side text not null,
  here_at timestamptz not null,
  ready_at timestamptz,
  start_at timestamptz,
  primary key (pair, side),
  -- It goes with the pair.
  foreign key (pair, side) references private.pair_sides (pair, side) on delete cascade
);
alter table private.together enable row level security;
revoke all on private.together from public, anon, authenticated, service_role;

/**
 * One step of one side, and how it stands after. The pair is held by whoever calls this, so two who tap at the same moment are seen one after the other, and both get the same start.
 * `start` and `now` are in milliseconds by this clock, so that each device can work out its own.
 */
create function private.step_together(pair uuid, side text, step text) returns jsonb language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare t timestamptz := clock_timestamp(); me private.together; them private.together; start timestamptz;
begin
  if not exists (select 1 from private.pairs p where p.id = step_together.pair and p.state = 'on') then return '{"no": "none"}'; end if;
  if step_together.step = 'leave' then
    delete from private.together x where x.pair = step_together.pair and x.side = step_together.side;
  else
    insert into private.together as x (pair, side, here_at) values (step_together.pair, step_together.side, t) on conflict (pair, side) do update set here_at = t,
      start_at = case when x.start_at > t - interval '10 minutes' then x.start_at end;
    if step_together.step = 'ready' then update private.together x set ready_at = t, start_at = null where x.pair = step_together.pair and x.side = step_together.side; end if;
    if step_together.step = 'wait' then update private.together x set ready_at = null where x.pair = step_together.pair and x.side = step_together.side; end if;
  end if;
  select * into me from private.together x where x.pair = step_together.pair and x.side = step_together.side;
  select * into them from private.together x where x.pair = step_together.pair and x.side <> step_together.side;
  -- Ready within two minutes of each other, and both still there.
  if me.ready_at > t - interval '2 minutes' and them.ready_at > t - interval '2 minutes' and them.here_at > t - interval '20 seconds' then
    start := t + interval '6 seconds';
    update private.together x set start_at = start, ready_at = null where x.pair = step_together.pair;
    me.start_at := start; me.ready_at := null; them.ready_at := null;
  end if;
  return jsonb_build_object('now', floor(extract(epoch from t) * 1000), 'start', floor(extract(epoch from me.start_at) * 1000),
    'me', jsonb_build_object('ready', coalesce(me.ready_at > t - interval '2 minutes', false)),
    'them', jsonb_build_object('here', coalesce(them.here_at > t - interval '20 seconds', false), 'ready', coalesce(them.ready_at > t - interval '2 minutes' and them.here_at > t - interval '20 seconds', false)));
end $$;

create function public.move_together(step text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare s private.pair_sides := private.my_side();
begin
  return case when s.pair is null then '{"no": "none"}'::jsonb else private.step_together(s.pair, s.side, move_together.step) end;
end $$;
/** With the link. Leaving works however often it was used. */
create function public.link_together(link text, step text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare o record;
begin
  select * into o from private.open_link(link_together.link, 'together', 60, 2000);
  if o.pair is null then return null; end if; if o.often and link_together.step <> 'leave' then return '{"no": "often"}'; end if;
  return private.step_together(o.pair, 'buddy', link_together.step);
end $$;

/** As before, and the times of a round that nobody left properly. */
create or replace function private.tidy_pairs() returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.end_pair(p.id, 'time') from private.pairs p where p.state <> 'over' and p.until <= now();
  delete from private.pairs p where p.state = 'over' and p.over_at < now() - interval '7 days';
  delete from private.nudges n where n.made_at < now() - interval '14 days';
  delete from private.pair_days d where d.day < current_date - 15 and d.day <> coalesce((select max(m.day) from private.pair_days m where m.pair = d.pair and m.side = d.side and m.what = 'moved'), '-infinity');
  delete from private.push_sent s where s.at < now() - interval '30 days';
  delete from private.push_people p where not exists (select 1 from private.push_addresses a where a.person = p.person) and coalesce(p.hold_until, '-infinity') < now() and coalesce(p.still_since, '-infinity') < current_date - 30;
  update private.push_people p set still_since = null, moved_again = null where p.moved_again < current_date - 60;
  delete from private.together t where t.here_at < now() - interval '1 day';
end $$;

revoke execute on all functions in schema private from public;
revoke execute on function private.step_together(uuid, text, text), private.tidy_pairs() from anon, authenticated, service_role;
revoke execute on function public.move_together(text) from public, anon, service_role;
grant execute on function public.move_together(text) to authenticated;
revoke execute on function public.link_together(text, text) from public, anon, authenticated;
grant execute on function public.link_together(text, text) to service_role;
