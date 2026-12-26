-- Ours, not the person's: what calls to Sarvam cost, and how many may go ahead. Only our server can use any of this.

create table public.calls (
  id uuid primary key default gen_random_uuid(),
  task text not null check (length(task) <= 60),
  model text check (length(model) <= 80),
  ms int check (ms >= 0),
  credits numeric not null default 0 check (credits >= 0),
  ok boolean not null,
  fallback boolean not null default false,
  request_id text check (length(request_id) <= 120),
  -- A one-way code for the person: private.code_of(person_id). Emptied when they delete everything.
  who text check (length(who) <= 64),
  made_at timestamptz not null default now(),
  server_at timestamptz not null default now()
);
create index calls_by_who on public.calls (who) where who is not null;

create table public.devices (
  id uuid not null default gen_random_uuid(),
  person_id uuid not null references auth.users (id) on delete cascade,
  -- Where to send a notification, as the browser gave it.
  address jsonb not null check (jsonb_typeof(address) = 'object' and length(address::text) <= 4000),
  made_at timestamptz not null default now(),
  server_at timestamptz not null default now(),
  primary key (person_id, id)
);

create table public.testers (
  id uuid not null default gen_random_uuid() unique,
  person_id uuid primary key references auth.users (id) on delete cascade,
  agreed_at timestamptz not null default now(),
  stopped_at timestamptz,
  made_at timestamptz not null default now(),
  server_at timestamptz not null default now()
);
create trigger stamp before insert or update on public.devices for each row execute function private.stamp();
create trigger stamp before insert or update on public.testers for each row execute function private.stamp();

-- What has been spent: one row for everything, one a day for each purse, one a day for each visitor.
create table private.call_counts (
  scope text not null check (scope in ('all', 'purse', 'visitor')),
  name text not null,
  day date not null,
  credits numeric not null default 0,
  seconds numeric not null default 0,
  primary key (scope, name, day)
);
insert into private.call_counts (scope, name, day) values ('all', '', '-infinity');

-- Set aside for calls that are still going.
create table private.call_holds (
  id uuid primary key default gen_random_uuid(),
  visitor text not null,
  purse text not null check (purse in ('public', 'building')),
  day date not null,
  credits numeric not null,
  seconds numeric not null,
  made_at timestamptz not null default now()
);

-- One bucket for each of Sarvam's own limits.
create table private.call_places (
  name text primary key,
  tokens double precision not null,
  at timestamptz not null
);

alter table public.calls enable row level security;
alter table public.devices enable row level security;
alter table public.testers enable row level security;
alter table private.call_counts enable row level security;
alter table private.call_holds enable row level security;
alter table private.call_places enable row level security;
revoke all on public.calls, public.devices, public.testers from public, anon, authenticated;
revoke all on private.call_counts, private.call_holds, private.call_places from public, anon, authenticated, service_role;
grant all on public.calls, public.devices, public.testers to service_role;

/** The same one-way code the server makes: the first 16 letters of sha256("taal:" + id). */
create function private.code_of(person uuid) returns text language sql immutable set search_path = '' as $$
  select left(encode(sha256(convert_to('taal:' || person::text, 'UTF8')), 'hex'), 16)
$$;

/**
 * May this call go ahead? Checks every limit and sets the most it can cost aside, as one step.
 * Everybody waits for the one row that counts everything, so of 50 calls at the same moment each sees what the last one took.
 * `caps` is the router's own Caps. A limit that is missing or broken refuses the call.
 * Gives { "ok": true, "hold": {...} }, or { "ok": false, "limit": "all" | "day" | "visitor" }.
 */
create function public.reserve_call(visitor text, purse text, signed_in boolean, credits numeric, seconds numeric, caps jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  asked_credits numeric := reserve_call.credits; asked_seconds numeric := reserve_call.seconds;
  today date; spent numeric; spent_today numeric; mine private.call_counts; hold private.call_holds;
begin
  -- Nothing is larger than NaN, so a broken number has to be stopped here.
  if (asked_credits >= 0 and asked_credits < 1000000 and asked_seconds >= 0 and asked_seconds < 1000000 and length(reserve_call.visitor) between 1 and 200 and reserve_call.purse in ('public', 'building')) is not true then
    raise exception 'The cost of that call could not be worked out.' using errcode = 'invalid_parameter_value';
  end if;
  select c.credits into strict spent from private.call_counts c where c.scope = 'all' for update;
  -- Read after the wait, so that a call held up past midnight counts for the new day. Days end at midnight in India.
  today := (clock_timestamp() at time zone 'Asia/Kolkata')::date;
  select coalesce(sum(c.credits), 0) into spent_today from private.call_counts c where c.scope = 'purse' and c.name = reserve_call.purse and c.day = today;
  select * into mine from private.call_counts c where c.scope = 'visitor' and c.name = reserve_call.visitor and c.day = today;

  -- "is not true" and not "is false": a missing limit gives null, and null must not let a call through.
  if (spent + asked_credits <= (caps ->> 'total')::numeric) is not true then return jsonb_build_object('ok', false, 'limit', 'all'); end if;
  if (spent_today + asked_credits <= (caps -> 'perDay' ->> reserve_call.purse)::numeric) is not true then return jsonb_build_object('ok', false, 'limit', 'day'); end if;
  if reserve_call.purse = 'public' then
    if (coalesce(mine.credits, 0) + asked_credits <= (caps ->> 'perVisitor')::numeric) is not true
      or (asked_seconds > 0 and (coalesce(mine.seconds, 0) + asked_seconds <= (caps -> 'talk' ->> case when signed_in then 'signedIn' else 'guest' end)::numeric) is not true)
    then return jsonb_build_object('ok', false, 'limit', 'visitor'); end if;
  end if;

  insert into private.call_counts as c (scope, name, day, credits, seconds)
  values ('all', '', '-infinity', asked_credits, asked_seconds), ('purse', reserve_call.purse, today, asked_credits, asked_seconds), ('visitor', reserve_call.visitor, today, asked_credits, asked_seconds)
  on conflict (scope, name, day) do update set credits = c.credits + excluded.credits, seconds = c.seconds + excluded.seconds;
  insert into private.call_holds (visitor, purse, day, credits, seconds) values (reserve_call.visitor, reserve_call.purse, today, asked_credits, asked_seconds) returning * into hold;
  return jsonb_build_object('ok', true, 'hold', to_jsonb(hold) - 'made_at');
end $$;

/** Puts what was really used in place of what was set aside. A second time does nothing. Used with zeros, it gives everything back. */
create function public.settle_call(hold uuid, credits numeric, seconds numeric) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare h private.call_holds;
begin
  -- A number we can't trust leaves the hold as it is: too much counted, never too little.
  if (settle_call.credits >= 0 and settle_call.credits < 1000000 and settle_call.seconds >= 0 and settle_call.seconds < 1000000) is not true then return; end if;
  -- The same row first, always, so that two calls can never wait for each other.
  perform 1 from private.call_counts c where c.scope = 'all' for update;
  delete from private.call_holds where id = settle_call.hold returning * into h;
  if not found then return; end if;
  update private.call_counts c set credits = c.credits + settle_call.credits - h.credits, seconds = c.seconds + settle_call.seconds - h.seconds
  where (c.scope, c.name, c.day) in (('all', '', '-infinity'::date), ('purse', h.purse, h.day), ('visitor', h.visitor, h.day));
end $$;

/** What is spent so far, in the shape the router's `spent()` gives. */
create function public.spent_on_calls(visitor text default null) returns jsonb language sql stable security definer set search_path = '' as $$
  with today as (select c.scope, c.name, c.credits, c.seconds from private.call_counts c where c.day = (now() at time zone 'Asia/Kolkata')::date)
  select jsonb_build_object(
    'total', (select c.credits from private.call_counts c where c.scope = 'all'),
    'today', jsonb_build_object(
      'public', coalesce((select credits from today where scope = 'purse' and name = 'public'), 0),
      'building', coalesce((select credits from today where scope = 'purse' and name = 'building'), 0)),
    'mine', coalesce((select jsonb_build_object('credits', credits, 'seconds', seconds) from today where scope = 'visitor' and name = spent_on_calls.visitor), '{"credits": 0, "seconds": 0}'))
$$;

/**
 * Takes a place in the queue for one of Sarvam's limits, and says how many milliseconds to wait before using it.
 * Null, with nothing taken, if that is longer than allowed. The same sum as MemoryLimits.take in the router, which also gives `burst` and `per_minute`.
 */
create function public.take_place(name text, max_wait_ms double precision, burst double precision, per_minute double precision) returns int
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare b private.call_places; moment timestamptz; tokens_now double precision; wait double precision;
begin
  if (burst >= 1 and burst < 100000 and per_minute > 0 and per_minute < 100000) is not true then
    raise exception 'That limit could not be read.' using errcode = 'invalid_parameter_value';
  end if;
  insert into private.call_places (name, tokens, at) values (take_place.name, burst, clock_timestamp()) on conflict (name) do nothing;
  select * into strict b from private.call_places p where p.name = take_place.name for update;
  moment := greatest(clock_timestamp(), b.at);
  tokens_now := least(burst, b.tokens + extract(epoch from moment - b.at) / 60 * per_minute);
  wait := case when tokens_now >= 1 then 0 else (1 - tokens_now) / per_minute * 60000 end;
  if (wait <= max_wait_ms) is not true then
    update private.call_places p set tokens = tokens_now, at = moment where p.name = take_place.name;
    return null;
  end if;
  update private.call_places p set tokens = tokens_now - 1, at = moment where p.name = take_place.name;
  return ceil(wait);
end $$;

/** Yesterday's counts for each visitor say nothing we still need. */
create function private.forget_old_visitors() returns void language sql security definer set search_path = '' as $$
  delete from private.call_counts where scope = 'visitor' and day < (now() at time zone 'Asia/Kolkata')::date - 1;
  delete from private.call_holds where made_at < now() - interval '2 days';
$$;

revoke execute on all functions in schema private from public;
revoke execute on function public.reserve_call(text, text, boolean, numeric, numeric, jsonb), public.settle_call(uuid, numeric, numeric), public.spent_on_calls(text),
  public.take_place(text, double precision, double precision, double precision) from public, anon, authenticated;
grant execute on function public.reserve_call(text, text, boolean, numeric, numeric, jsonb), public.settle_call(uuid, numeric, numeric), public.spent_on_calls(text),
  public.take_place(text, double precision, double precision, double precision) to service_role;
