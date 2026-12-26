-- What the coach knows, and the wall around Mind.
--
-- The general way in (the tables, for the person; the `general_` views, for our server) never shows a row from Mind,
-- and can't add or change one either. Mind's own code uses the `mind_` views, which show nothing else.
-- Our server's own role can't read the three tables at all, so a slip there meets the same wall.

create table public.facts (
  id uuid not null default gen_random_uuid(),
  person_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  realm text not null check (realm in ('home', 'move', 'food', 'mind', 'health')),
  kind text not null check (kind in ('pain', 'injury', 'allergy', 'condition', 'medicine', 'like', 'dislike', 'habit', 'worked')),
  fact text check (length(fact) between 1 and 200),
  words text check (length(words) <= 500),
  always boolean not null generated always as (kind in ('pain', 'injury', 'allergy', 'condition', 'medicine')) stored,
  state text not null default 'asked' check (state in ('asked', 'kept', 'replaced', 'removed')),
  replaces uuid check (replaces <> id),
  last_used timestamptz,
  until timestamptz,
  made_at timestamptz not null default now(),
  server_at timestamptz not null default now(),
  primary key (person_id, id),
  unique (person_id, realm, id),
  -- The realm is part of the link, so a fact outside Mind can't point into it.
  foreign key (person_id, realm, replaces) references public.facts (person_id, realm, id),
  constraint removed_facts_are_empty check ((state = 'removed') = (fact is null) and (state <> 'removed' or words is null))
);
create index facts_by_server_at on public.facts (person_id, server_at);
create index facts_by_replaces on public.facts (person_id, realm, replaces) where replaces is not null;

create table public.talks (
  id uuid not null default gen_random_uuid(),
  person_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  realm text not null check (realm in ('home', 'move', 'food', 'mind', 'health')),
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  note text check (length(note) <= 1500),
  made_at timestamptz not null default now(),
  server_at timestamptz not null default now(),
  primary key (person_id, id),
  unique (person_id, realm, id)
);
create index talks_by_server_at on public.talks (person_id, server_at);

create table public.turns (
  id uuid not null default gen_random_uuid(),
  person_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  talk_id uuid not null,
  -- The talk's own realm. The link below holds them together.
  realm text not null,
  n int not null check (n > 0),
  who text not null check (who in ('person', 'coach')),
  words text not null check (length(words) <= 4000),
  did jsonb check (length(did::text) <= 4000),
  made_at timestamptz not null default now(),
  server_at timestamptz not null default now(),
  primary key (person_id, id),
  unique (person_id, talk_id, n),
  foreign key (person_id, realm, talk_id) references public.talks (person_id, realm, id) on delete cascade
);
create index turns_by_talk on public.turns (person_id, realm, talk_id);
create index turns_by_server_at on public.turns (person_id, server_at);
create index turns_by_age on public.turns (server_at);

/** Removing a fact is one change of `state`. Its text goes with it. */
create function private.empty_fact() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.state = 'removed' then new.fact := null; new.words := null; end if;
  return new;
end $$;

/**
 * A fact that is kept puts the one it replaces to rest. Removing a fact also empties every version before and after it.
 * Saying no to one that was only asked about leaves the older fact as it was.
 */
create function private.settle_facts() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.state = 'kept' then
    update public.facts f set state = 'replaced' where f.person_id = new.person_id and f.realm = new.realm and f.id = new.replaces and f.state in ('asked', 'kept');
  elsif new.state = 'removed' then
    update public.facts f set state = 'removed'
    where f.person_id = new.person_id and f.realm = new.realm and f.state <> 'removed' and ((f.id = new.replaces and old.state <> 'asked') or f.replaces = new.id);
  end if;
  return null;
end $$;

create trigger empty_fact before insert or update on public.facts for each row execute function private.empty_fact();
create trigger settle_facts after insert or update of state on public.facts for each row execute function private.settle_facts();
create trigger stamp before insert or update on public.facts for each row execute function private.stamp();
create trigger stamp before insert or update on public.talks for each row execute function private.stamp();
create trigger stamp before insert or update on public.turns for each row execute function private.stamp();

alter table public.facts enable row level security;
alter table public.talks enable row level security;
alter table public.turns enable row level security;
revoke all on public.facts, public.talks, public.turns from public, anon, authenticated, service_role;
grant select, insert, update on public.facts to authenticated;
grant select, insert, update, delete on public.talks to authenticated;
grant select, insert on public.turns to authenticated;

create policy general_read on public.facts for select to authenticated using (person_id = (select auth.uid()) and realm <> 'mind');
create policy general_add on public.facts for insert to authenticated with check (person_id = (select auth.uid()) and realm <> 'mind');
create policy general_change on public.facts for update to authenticated using (person_id = (select auth.uid()) and realm <> 'mind') with check (person_id = (select auth.uid()) and realm <> 'mind');
create policy general on public.talks for all to authenticated using (person_id = (select auth.uid()) and realm <> 'mind') with check (person_id = (select auth.uid()) and realm <> 'mind');
-- Words past their 30 days can't be read, even on a night when the wipe below didn't run.
create policy general_read on public.turns for select to authenticated using (person_id = (select auth.uid()) and realm <> 'mind' and server_at > now() - interval '30 days');
create policy general_add on public.turns for insert to authenticated with check (person_id = (select auth.uid()) and realm <> 'mind');

-- Mind's own way in. These run with the owner's rights on purpose: the rules above hide Mind from everybody else.
create view public.mind_facts with (security_barrier = true) as
  select * from public.facts where realm = 'mind' and person_id = (select auth.uid()) with check option;
create view public.mind_talks with (security_barrier = true) as
  select * from public.talks where realm = 'mind' and person_id = (select auth.uid()) with check option;
create view public.mind_turns with (security_barrier = true) as
  select * from public.turns where realm = 'mind' and person_id = (select auth.uid()) and server_at > now() - interval '30 days' with check option;
alter view public.mind_facts alter column realm set default 'mind';
alter view public.mind_talks alter column realm set default 'mind';
alter view public.mind_turns alter column realm set default 'mind';

-- What our server's own role may use, for the night's plan and the like.
create view public.general_facts with (security_barrier = true) as select * from public.facts where realm <> 'mind' with check option;
create view public.general_talks with (security_barrier = true) as select * from public.talks where realm <> 'mind' with check option;
create view public.general_turns with (security_barrier = true) as select * from public.turns where realm <> 'mind' and server_at > now() - interval '30 days' with check option;

revoke all on public.mind_facts, public.mind_talks, public.mind_turns, public.general_facts, public.general_talks, public.general_turns from public, anon, authenticated, service_role;
grant select, insert, update on public.mind_facts to authenticated;
grant select, insert, update, delete on public.mind_talks to authenticated;
grant select, insert on public.mind_turns to authenticated;
grant select, insert, update on public.general_facts to service_role;
grant select, insert, update, delete on public.general_talks to service_role;
grant select, insert on public.general_turns to service_role;

/** The words of a talk are kept for 30 days, then only the talk's note. Age is counted from when the words reached us. */
create function public.wipe_old_words() returns int language plpgsql security definer set search_path = '' as $$
declare wiped int;
begin
  delete from public.turns t where t.server_at <= now() - interval '30 days';
  get diagnostics wiped = row_count;
  return wiped;
end $$;
revoke execute on function public.wipe_old_words() from public, anon, authenticated;
grant execute on function public.wipe_old_words() to service_role;
revoke execute on all functions in schema private from public;
