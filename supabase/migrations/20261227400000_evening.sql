-- The evening check-in: a talk of two minutes with a voice agent, one a day for each person.
-- This holds only that there was one, and when. Never a word of it.

create table private.evenings (
  -- The one-way code for the person, private.code_of(id), as in the counts. Removed when they delete everything.
  who text not null check (length(who) between 1 and 64),
  -- The person's own day in India. It turns at 4 am, like every day in the app.
  day date not null,
  -- When the agent's address was given out. Until then the place is only claimed.
  began_at timestamptz,
  -- What was set aside for it, in private.call_holds.
  hold uuid,
  ended_at timestamptz,
  checks int not null default 0,
  made_at timestamptz not null default now(),
  primary key (who, day)
);
alter table private.evenings enable row level security;
revoke all on private.evenings from public, anon, authenticated, service_role;

create function private.evening_day() returns date language sql stable set search_path = '' as $$
  select ((clock_timestamp() at time zone 'Asia/Kolkata') - interval '4 hours')::date
$$;

/** Has this person's talk of today been used? */
create function public.evening_done(who text) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.evenings e where e.who = evening_done.who and e.day = private.evening_day())
$$;

/** Takes today's place. True for one asker only, however many ask at the same moment. */
create function public.claim_evening(who text) returns boolean language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
begin
  insert into private.evenings (who, day) values (claim_evening.who, private.evening_day()) on conflict do nothing;
  return found;
end $$;

/** Sarvam gave no address, so nothing was used: the place is free again. Once a talk has begun it never is. */
create function public.free_evening(who text) returns void language sql security definer set search_path = '' as $$
  delete from private.evenings e where e.who = free_evening.who and e.day = private.evening_day() and e.began_at is null
$$;

/** The address is about to be given out. From now on the clock runs, and it is this one, not the browser's. */
create function public.start_evening(who text, hold uuid default null) returns boolean language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
begin
  update private.evenings e set began_at = clock_timestamp(), hold = start_evening.hold where e.who = start_evening.who and e.day = private.evening_day() and e.began_at is null;
  return found;
end $$;

/** May the words of this talk be checked? Only while it goes on, and only so many times. `seconds` is how long a talk may be, with a little room. */
create function public.check_evening(who text, seconds int, most int) returns boolean language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
begin
  update private.evenings e set checks = e.checks + 1
  where e.who = check_evening.who and e.ended_at is null and e.began_at > clock_timestamp() - make_interval(secs => check_evening.seconds) and e.checks < check_evening.most;
  return found;
end $$;

/**
 * The talk is over. Gives what was set aside for it and how long it was by our own clock, for the bill. Null the second time, or when there was none.
 * A talk nobody ends stays counted in full.
 */
create function public.end_evening(who text) returns jsonb language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare e private.evenings; h private.call_holds;
begin
  update private.evenings set ended_at = clock_timestamp()
  where who = end_evening.who and ended_at is null and began_at > clock_timestamp() - interval '1 hour' returning * into e;
  if not found then return null; end if;
  select * into h from private.call_holds where id = e.hold;
  return jsonb_build_object('hold', case when h.id is null then null else to_jsonb(h) - 'made_at' end, 'seconds', extract(epoch from e.ended_at - e.began_at));
end $$;

create or replace function private.forget_old_visitors() returns void language sql security definer set search_path = '' as $$
  delete from private.call_counts where scope = 'visitor' and day < (now() at time zone 'Asia/Kolkata')::date - 1;
  delete from private.call_holds where made_at < now() - interval '2 days';
  delete from private.evenings where made_at < now() - interval '2 days';
$$;

/** As before, and the evenings too. */
create or replace function public.delete_everything() returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); code text := private.code_of(me);
begin
  if me is null then raise exception 'Nobody is signed in.' using errcode = 'insufficient_privilege'; end if;
  update public.calls set who = null where who = code;
  delete from private.call_counts where scope = 'visitor' and name = code;
  update private.call_holds set visitor = '' where visitor = code;
  delete from private.evenings where who = code;
  delete from auth.users where id = me;
end $$;

revoke execute on all functions in schema private from public;
revoke execute on function public.evening_done(text), public.claim_evening(text), public.free_evening(text), public.start_evening(text, uuid), public.check_evening(text, int, int), public.end_evening(text) from public, anon, authenticated;
grant execute on function public.evening_done(text), public.claim_evening(text), public.free_evening(text), public.start_evening(text, uuid), public.check_evening(text, int, int), public.end_evening(text) to service_role;
