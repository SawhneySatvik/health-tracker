-- What is planned. A person may change their own plan. What the specialists argued about is theirs to read, not to rewrite.

create table public.plans (
  id uuid not null default gen_random_uuid(),
  person_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  week_start date not null,
  version int not null default 1 check (version > 0),
  made_by text not null check (made_by in ('setup', 'night', 'week', 'asked')),
  state text not null default 'offered' check (state in ('offered', 'on', 'old')),
  made_at timestamptz not null default now(),
  server_at timestamptz not null default now(),
  primary key (person_id, id),
  unique (person_id, week_start, version)
);
create unique index one_plan_on_a_week on public.plans (person_id, week_start) where state = 'on';

-- The person is part of every link between tables, so a row can never hang from someone else's.
create table public.plan_items (
  id uuid not null default gen_random_uuid(),
  person_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  plan_id uuid not null,
  day date not null,
  slot text not null check (length(slot) between 1 and 40),
  kind text not null check (length(kind) between 1 and 40),
  what text not null check (length(what) between 1 and 200),
  why text[] not null default '{}' check (length(array_to_string(why, ' ')) <= 2000),
  state text not null default 'to_do' check (state in ('to_do', 'done', 'moved', 'let_go')),
  -- The log that ticked it off. It may still be on its way from a phone with no signal, so this is not a foreign key.
  entry_id uuid,
  made_at timestamptz not null default now(),
  server_at timestamptz not null default now(),
  primary key (person_id, id),
  foreign key (person_id, plan_id) references public.plans (person_id, id) on delete cascade
);
create index plan_items_by_day on public.plan_items (person_id, day);
create index plan_items_by_plan on public.plan_items (person_id, plan_id);

create table public.ideas (
  id uuid not null default gen_random_uuid(),
  person_id uuid not null references auth.users (id) on delete cascade,
  plan_id uuid not null,
  "from" text not null check ("from" in ('move', 'food', 'mind', 'health')),
  round smallint not null check (round between 1 and 2),
  change jsonb not null check (jsonb_typeof(change) = 'object' and length(change::text) <= 2000),
  why text[] not null default '{}' check (length(array_to_string(why, ' ')) <= 2000),
  outcome text not null check (outcome in ('taken', 'trimmed', 'dropped')),
  rule text check (length(rule) <= 120),
  made_at timestamptz not null default now(),
  server_at timestamptz not null default now(),
  primary key (person_id, id),
  foreign key (person_id, plan_id) references public.plans (person_id, id) on delete cascade
);
create index ideas_by_plan on public.ideas (person_id, plan_id);

create table public.reminders (
  id uuid not null default gen_random_uuid(),
  person_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  what text not null check (length(what) between 1 and 200),
  at text not null check (private.are_times(array[at])),
  days smallint[] not null default '{}' check (days <@ array[0, 1, 2, 3, 4, 5, 6]::smallint[]),
  way text not null default 'push' check (way in ('push', 'call')),
  "on" boolean not null default true,
  last_sent timestamptz,
  made_at timestamptz not null default now(),
  server_at timestamptz not null default now(),
  primary key (person_id, id)
);

-- Added up from the logs by our server each night. Can always be made again.
create table public.days (
  id uuid not null default gen_random_uuid() unique,
  person_id uuid not null references auth.users (id) on delete cascade,
  day date not null,
  totals jsonb not null default '{}' check (jsonb_typeof(totals) = 'object'),
  beat text not null default 'empty' check (beat in ('done', 'rest', 'empty')),
  note text check (length(note) <= 500),
  made_at timestamptz not null default now(),
  server_at timestamptz not null default now(),
  primary key (person_id, day)
);

create trigger stamp before insert or update on public.plans for each row execute function private.stamp();
create trigger stamp before insert or update on public.plan_items for each row execute function private.stamp();
create trigger stamp before insert or update on public.ideas for each row execute function private.stamp();
create trigger stamp before insert or update on public.reminders for each row execute function private.stamp();
create trigger stamp before insert or update on public.days for each row execute function private.stamp();
create index plan_items_by_server_at on public.plan_items (person_id, server_at);

alter table public.plans enable row level security;
alter table public.plan_items enable row level security;
alter table public.ideas enable row level security;
alter table public.reminders enable row level security;
alter table public.days enable row level security;

revoke all on public.plans, public.plan_items, public.ideas, public.reminders, public.days from public, anon, authenticated;
grant all on public.plans, public.plan_items, public.ideas, public.reminders, public.days to service_role;
grant select, insert, update on public.plans, public.plan_items to authenticated;
grant select on public.ideas, public.days to authenticated;
grant select, delete, insert (id, person_id, what, at, days, way, "on", made_at), update (what, at, days, way, "on") on public.reminders to authenticated;

create policy own_read on public.plans for select to authenticated using (person_id = (select auth.uid()));
create policy own_add on public.plans for insert to authenticated with check (person_id = (select auth.uid()));
create policy own_change on public.plans for update to authenticated using (person_id = (select auth.uid())) with check (person_id = (select auth.uid()));
create policy own_read on public.plan_items for select to authenticated using (person_id = (select auth.uid()));
create policy own_add on public.plan_items for insert to authenticated with check (person_id = (select auth.uid()));
create policy own_change on public.plan_items for update to authenticated using (person_id = (select auth.uid())) with check (person_id = (select auth.uid()));
create policy own_read on public.ideas for select to authenticated using (person_id = (select auth.uid()));
create policy own_read on public.days for select to authenticated using (person_id = (select auth.uid()));
-- Guests can do everything except phone calls.
create policy own on public.reminders for all to authenticated using (person_id = (select auth.uid()))
  with check (person_id = (select auth.uid()) and (way <> 'call' or not private.is_guest()));
