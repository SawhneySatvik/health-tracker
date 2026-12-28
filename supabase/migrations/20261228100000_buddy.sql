-- The buddy: one person you choose sees that you moved, and can nudge you with a ready-made line.
-- What a buddy may see is copied by the device into tables of its own, and the answer is made from those alone. So a log, a mark or a medicine
-- can't slip out: no function here that answers a buddy reads one. Nobody reaches the tables themselves, only the functions at the end.

/**
 * A name and nothing else: letters, their marks, dots, hyphens and apostrophes, in two words at most, so that it can't be a letter to somebody. Our server strips the rest first and counts the letters
 * (`plainName` in src/buddy/name.ts). This stands behind it, and doesn't lean on the database's own idea of a letter: it counts the marks along with them, and in our scripts there can be two for each.
 */
create function private.is_name(name text) returns boolean language sql immutable set search_path = '' as $$
  select length(name) between 1 and 60 and name = btrim(name) and name !~ ' .* '
    and name ~ '^[^\u0001-\u001F!-&(-,/-@\[-`{-\u00BF\u00D7\u00F7\u0964-\u096F\u2000-\u2BFF\u3000-\u303F\uD800-\uF8FF\uFE00-\uFE0F\uFEFF-\uFFFF\U00010000-\U0010FFFF]+$'
    and name ~ '[^ .''-]'
$$;

/** Today, somewhere. A day turns at 4 in the morning, as everywhere in Taal. */
create function private.today_in(zone text) returns date language sql stable set search_path = '' as $$
  select ((clock_timestamp() at time zone zone) - interval '4 hours')::date
$$;

create table private.pairs (
  id uuid primary key default gen_random_uuid(),
  -- Who invited.
  person uuid not null references auth.users (id) on delete cascade,
  -- SHA-256 of what opens it. While it is asked that is the token in the link that was sent, and the token itself is only ever in that link. From the yes on it is a key that only the friend's own device has.
  -- Empty once a friend took it with their account, and once it is over.
  link text unique check (link ~ '^[0-9a-f]{64}$'),
  state text not null default 'asked' check (state in ('asked', 'on', 'over')),
  -- The language they asked in, for the page the link opens.
  language text not null check (language in ('en', 'hi', 'bn', 'ta', 'te', 'mr', 'gu', 'kn', 'ml', 'od')),
  until timestamptz not null,
  made_at timestamptz not null default now(),
  yes_at timestamptz,
  over_at timestamptz,
  -- Whose doing the end was. `gone`: an account that was deleted. No reason is kept.
  ended_by text check (ended_by in ('person', 'buddy', 'time', 'gone')),
  constraint over_is_over check ((state = 'over') = (over_at is not null) and (state <> 'over' or link is null))
);
create index pairs_by_person on private.pairs (person, made_at);
-- The links that were answered and the keys that were replaced. They open nothing any more, and whoever still has one is told that it was answered, and not whose it was. They go when the pair ends.
create table private.old_links (
  link text primary key check (link ~ '^[0-9a-f]{64}$'),
  pair uuid not null references private.pairs (id) on delete cascade
);

-- The two sides of a pair that isn't over. Everything about them hangs from here, so when a pair ends, this and all of it goes.
create table private.pair_sides (
  pair uuid not null references private.pairs (id) on delete cascade,
  side text not null check (side in ('person', 'buddy')),
  -- Their account. Empty for a buddy who has only the link.
  who uuid references auth.users (id) on delete cascade,
  name text check (private.is_name(name)),
  -- When it was last changed after the yes. Once a day is enough for a name, and too seldom for a talk.
  named_at timestamptz,
  -- Lets the other see their days. Always so for the person who invited.
  shares boolean not null default false,
  shows text[] not null default '{}' check (shows <@ array['week', 'plan', 'last', 'cheers']),
  -- The other may be told after three quiet days.
  quiet_ok boolean not null default false,
  zone text not null default 'Asia/Kolkata' check (private.is_zone(zone)),
  -- Quiet days are counted from here.
  since date,
  plan date[] not null default '{}' check (cardinality(plan) <= 7),
  -- The id of a movement card, never words.
  last text check (last ~ '^[a-z0-9_]{1,60}$'),
  primary key (pair, side),
  constraint the_person_has_an_account check (side = 'buddy' or (who is not null and shares and name is not null)),
  constraint only_accounts_show_days check (not shares or (who is not null and name is not null)),
  constraint only_what_is_shown check ((shares or shows = '{}') and ('plan' = any (shows) or plan = '{}') and ('last' = any (shows) or last is null))
);
-- One buddy at a time, on whichever side. The database itself holds to it, however many ask at the same moment.
create unique index one_buddy_at_a_time on private.pair_sides (who) where who is not null;

create table private.pair_days (
  pair uuid not null,
  side text not null,
  day date not null,
  what text not null check (what in ('moved', 'rest')),
  primary key (pair, side, day),
  foreign key (pair, side) references private.pair_sides (pair, side) on delete cascade
);

create table private.nudges (
  id uuid primary key default gen_random_uuid(),
  pair uuid not null,
  -- Who sent it.
  side text not null,
  what text not null check (what in ('go', 'proud', 'here', 'rest', 'kind', 'thanks')),
  day date not null,
  -- The first, second or third of that day. There is no fourth.
  n smallint not null check (n between 1 and 3),
  made_at timestamptz not null default now(),
  seen_at timestamptz,
  unique (pair, side, day, n),
  foreign key (pair, side) references private.pair_sides (pair, side) on delete cascade
);

-- How often a link was used.
create table private.link_uses (
  pair uuid not null references private.pairs (id) on delete cascade,
  door text not null check (door in ('with', 'together')),
  minute_at timestamptz not null,
  in_minute int not null,
  day_at timestamptz not null,
  in_day int not null,
  primary key (pair, door)
);

alter table private.pairs enable row level security;
alter table private.old_links enable row level security;
alter table private.pair_sides enable row level security;
alter table private.pair_days enable row level security;
alter table private.nudges enable row level security;
alter table private.link_uses enable row level security;
revoke all on private.pairs, private.old_links, private.pair_sides, private.pair_days, private.nudges, private.link_uses from public, anon, authenticated, service_role;

/** Ends it at once: the link opens nothing, and what was shown, the nudges and all that hangs from the two sides is gone. Asking twice does no harm. */
create function private.end_pair(pair uuid, ended_by text) returns void language plpgsql security definer set search_path = '' as $$
begin
  update private.pairs p set state = 'over', link = null, over_at = now(), ended_by = end_pair.ended_by where p.id = end_pair.pair and p.state <> 'over';
  delete from private.pair_sides s where s.pair = end_pair.pair;
  delete from private.link_uses u where u.pair = end_pair.pair;
  delete from private.old_links l where l.pair = end_pair.pair;
end $$;

/** A side also goes when its account is deleted. The other can't stay behind alone, with days nobody may see any more. */
create function private.end_with_side() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform private.end_pair(old.pair, 'gone');
  return null;
end $$;
create trigger end_with_side after delete on private.pair_sides for each row execute function private.end_with_side();

/** Whoever asks, or an error. */
create function private.me() returns uuid language plpgsql stable set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Nobody is signed in.' using errcode = 'insufficient_privilege'; end if;
  return auth.uid();
end $$;
create function private.must_agree() returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.agreed() then raise exception 'There is no yes for health data.' using errcode = 'TA001'; end if;
end $$;

/** The side of whoever asks, and holds the pair still until this is done. Nothing when there is no pair. */
create function private.my_side() returns private.pair_sides language plpgsql security definer set search_path = '' as $$
declare s private.pair_sides; old uuid;
begin
  select p.id into old from private.pairs p join private.pair_sides x on x.pair = p.id where x.who = private.me() and p.until <= now();
  if found then perform private.end_pair(old, 'time'); end if;
  perform 1 from private.pairs p where p.id = (select x.pair from private.pair_sides x where x.who = private.me()) for update;
  select * into s from private.pair_sides x where x.who = private.me();
  return s;
end $$;

/**
 * The day since when somebody has been quiet, or nothing. Three days have to have gone by with neither a movement nor a rest: a rest day isn't a quiet day.
 * `since` stands for that spell, so that it is spoken of once. After two weeks nobody is told any more.
 */
create function private.quiet_since(since date, today date, rests date[]) returns date language sql immutable set search_path = '' as $$
  select since where today - since <= 14 and not today = any (rests) and 3 <= (select count(*) from generate_series(1, today - since - 1) as g (n) where not since + g.n = any (rests))
$$;
create function private.quiet_side(s private.pair_sides) returns date language sql stable security definer set search_path = '' as $$
  select private.quiet_since(
    greatest(s.since, (select max(d.day) from private.pair_days d where d.pair = s.pair and d.side = s.side and d.what = 'moved')),
    private.today_in(s.zone), array(select d.day from private.pair_days d where d.pair = s.pair and d.side = s.side and d.what = 'rest'))
$$;

/**
 * All that one side ever sees of the other. This is the only place it is made, field by field. Our server checks it against the same list again (`Shown` in src/buddy/shapes.ts).
 */
create function private.shown(of_pair uuid, of_side text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare s private.pair_sides; today date; seen jsonb;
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
  return seen;
end $$;

create function private.other(side text) returns text language sql immutable set search_path = '' as $$ select case side when 'person' then 'buddy' else 'person' end $$;
/** The day nudges are counted by is the inviter's, for both. */
create function private.pair_day(pair uuid) returns date language sql stable security definer set search_path = '' as $$
  select private.today_in(s.zone) from private.pair_sides s where s.pair = pair_day.pair and s.side = 'person'
$$;
/** Which lines one side may send. Somebody who sees the other's days can cheer them on. Somebody who shows their own can say thanks. */
create function private.may_send(pair uuid, side text) returns text[] language sql stable security definer set search_path = '' as $$
  select case when p.state <> 'on' then '{}' when o.shares and s.shares then array['go', 'proud', 'here', 'rest', 'kind', 'thanks'] when o.shares then array['go', 'proud', 'here', 'rest', 'kind'] else array['thanks', 'go', 'proud', 'here'] end
  from private.pairs p join private.pair_sides s on s.pair = p.id and s.side = may_send.side join private.pair_sides o on o.pair = p.id and o.side = private.other(may_send.side) where p.id = may_send.pair
$$;
/** What stands between the two, from one side: the lines that came, how many may still go out today, and which. */
create function private.between_them(pair uuid, side text) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'nudges', coalesce((select jsonb_agg(jsonb_build_object('id', n.id, 'what', n.what, 'day', n.day, 'seen', n.seen_at is not null) order by n.made_at desc, n.n desc)
      from private.nudges n where n.pair = between_them.pair and n.side <> between_them.side and n.day > private.pair_day(between_them.pair) - 7), '[]'),
    'left', 3 - (select count(*) from private.nudges n where n.pair = between_them.pair and n.side = between_them.side and n.day = private.pair_day(between_them.pair)),
    'can', to_jsonb(private.may_send(between_them.pair, between_them.side)))
$$;

/** The pair has to be held by whoever calls this, so that two at the same moment are counted one after the other. The table has no room for a fourth in any case. */
create function private.send_nudge(pair uuid, side text, what text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare today date := private.pair_day(send_nudge.pair); had int; made uuid;
begin
  if not coalesce(send_nudge.what = any (private.may_send(send_nudge.pair, send_nudge.side)), false) then return '{"no": "none"}'; end if;
  select count(*) into had from private.nudges n where n.pair = send_nudge.pair and n.side = send_nudge.side and n.day = today;
  if had >= 3 then return '{"no": "enough"}'; end if;
  insert into private.nudges (pair, side, what, day, n) values (send_nudge.pair, send_nudge.side, send_nudge.what, today, had + 1) returning id into made;
  return jsonb_build_object('id', made);
end $$;
create function private.saw(pair uuid, side text, ids uuid[]) returns void language sql security definer set search_path = '' as $$
  update private.nudges n set seen_at = coalesce(n.seen_at, now()) where n.pair = saw.pair and n.side <> saw.side and n.id = any (saw.ids)
$$;

/** Somebody said yes. From this day on quiet days are counted. */
create function private.begin_pair(pair uuid) returns void language sql security definer set search_path = '' as $$
  update private.pairs p set state = 'on', yes_at = now(), until = now() + interval '180 days' where p.id = begin_pair.pair and p.state = 'asked';
  update private.pair_sides s set since = private.today_in(s.zone) where s.pair = begin_pair.pair and s.shares and s.since is null;
$$;

-- For the person who is signed in. Each looks only at whose token it is.

create function public.my_buddy() returns jsonb language plpgsql security definer set search_path = '' as $$
declare s private.pair_sides := private.my_side(); p private.pairs; o private.pair_sides;
begin
  if s.pair is not null then
    select * into p from private.pairs x where x.id = s.pair;
    select * into o from private.pair_sides x where x.pair = s.pair and x.side = private.other(s.side);
  end if;
  return jsonb_build_object('in', true, 'agreed', private.agreed(),
    'pair', case when s.pair is not null then jsonb_build_object('side', s.side, 'state', p.state, 'me', s.name, 'other', o.name, 'until', p.until,
      'mine', jsonb_build_object('shares', s.shares, 'shows', to_jsonb(s.shows), 'quiet_ok', s.quiet_ok), 'app', o.who is not null,
      'seen_as', private.shown(s.pair, s.side), 'them', case when p.state = 'on' then private.shown(s.pair, o.side) end) || private.between_them(s.pair, s.side) end,
    'ended', s.pair is null and coalesce((select x.ended_by <> 'person' and x.over_at > now() - interval '7 days' from private.pairs x where x.person = private.me() and x.state = 'over' order by x.over_at desc limit 1), false));
end $$;

create function public.invite_buddy(link text, me text, other text, shows text[], quiet_ok boolean, language text, zone text) returns jsonb language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare s private.pair_sides; made uuid;
begin
  perform private.must_agree();
  s := private.my_side(); if s.pair is not null then return '{"no": "busy"}'; end if;
  -- One after another, so that ten really is ten.
  perform pg_advisory_xact_lock(hashtextextended(private.me()::text, 0));
  if (select count(*) from private.pairs p where p.person = private.me() and p.made_at > now() - interval '1 day') >= 10 then return '{"no": "enough"}'; end if;
  insert into private.pairs (person, link, language, until) values (private.me(), invite_buddy.link, invite_buddy.language, now() + interval '7 days') returning id into made;
  insert into private.pair_sides (pair, side, who, name, shares, shows, quiet_ok, zone)
  values (made, 'person', private.me(), invite_buddy.me, true, invite_buddy.shows, invite_buddy.quiet_ok, case when private.is_zone(invite_buddy.zone) then invite_buddy.zone else 'Asia/Kolkata' end),
    (made, 'buddy', null, invite_buddy.other, false, '{}', false, 'Asia/Kolkata');
  return '{"ok": true}';
exception when unique_violation then return '{"no": "busy"}'; -- Another tab was a moment faster.
end $$;

/**
 * A new link while nobody has said yes. The old one opens nothing from now on. And after the yes, for a friend with another phone: then the key on the old phone is worth nothing at once, and it waits for a yes again,
 * so that whoever finds the old phone, or the new link, sees no day before that. A friend with an account needs no link.
 */
create function public.new_buddy_link(link text) returns jsonb language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare s private.pair_sides := private.my_side(); p private.pairs;
begin
  select x.* into p from private.pairs x join private.pair_sides b on b.pair = x.id and b.side = 'buddy' where x.id = s.pair and s.side = 'person' and b.who is null;
  if not found then return '{"no": "none"}'; end if;
  -- A link that nobody had answered is no "answered" one. It opens nothing, like any other.
  if p.state = 'on' then perform private.change_key(p.id, new_buddy_link.link); end if;
  update private.pairs x set link = new_buddy_link.link, state = 'asked', until = now() + interval '7 days' where x.id = p.id;
  return '{"ok": true}';
end $$;

/** Changes the name, or what is shown. What is switched off is wiped with it. Once somebody has said yes, the name changes once a day at most. */
create function public.change_buddy(changes jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare s private.pair_sides := private.my_side(); show_days boolean;
begin
  if s.pair is null then return '{"no": "none"}'; end if;
  show_days := s.side = 'person' or coalesce((changes ->> 'shares')::boolean, s.shares);
  if show_days and not s.shares then perform private.must_agree(); end if;
  if changes ->> 'me' <> s.name and exists (select 1 from private.pairs p where p.id = s.pair and p.yes_at is not null) then
    if s.named_at > now() - interval '1 day' then return '{"no": "enough"}'; end if;
    s.named_at := now();
  end if;
  s.name := coalesce(changes ->> 'me', s.name);
  s.shows := case when not show_days then '{}' when changes ? 'shows' then array(select jsonb_array_elements_text(changes -> 'shows')) else s.shows end;
  update private.pair_sides x set name = s.name, named_at = s.named_at, shares = show_days, shows = s.shows, quiet_ok = show_days and coalesce((changes ->> 'quiet_ok')::boolean, s.quiet_ok),
    since = case when not show_days then null when s.shares then s.since else private.today_in(s.zone) end,
    plan = case when 'plan' = any (s.shows) then s.plan else '{}' end, last = case when 'last' = any (s.shows) then s.last end
  where x.pair = s.pair and x.side = s.side;
  if not show_days then delete from private.pair_days d where d.pair = s.pair and d.side = s.side; end if;
  return '{"ok": true}';
end $$;

/**
 * What the device knows of the last seven days, today, and the rest days ahead, in the place of what stood there. A log that was taken back is gone here too.
 * Takes only days, and only what is switched on. False when there is nobody to show it to, and then nothing is written down.
 */
create function public.show_buddy(news jsonb) returns boolean language plpgsql security definer set search_path = '' as $$
declare s private.pair_sides := private.my_side(); today date;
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
  update private.pair_sides x set zone = s.zone,
    plan = case when 'plan' = any (s.shows) and news ? 'plan' then array(select distinct p.d::date from jsonb_array_elements_text(news -> 'plan') as p (d) where p.d::date between today and today + 6) else x.plan end,
    last = case when 'last' = any (s.shows) and news ? 'last' then news ->> 'last' else x.last end
  where x.pair = s.pair and x.side = s.side;
  return true;
end $$;

create function public.nudge_buddy(what text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare s private.pair_sides := private.my_side();
begin
  return case when s.pair is null then '{"no": "none"}'::jsonb else private.send_nudge(s.pair, s.side, nudge_buddy.what) end;
end $$;
create function public.saw_nudges(ids uuid[]) returns void language plpgsql security definer set search_path = '' as $$
declare s private.pair_sides := private.my_side();
begin
  perform private.saw(s.pair, s.side, saw_nudges.ids);
end $$;
create function public.stop_buddy() returns void language plpgsql security definer set search_path = '' as $$
declare s private.pair_sides := private.my_side();
begin
  perform private.end_pair(s.pair, s.side);
end $$;

/** What opens the pair changes, and what opened it before opens nothing from now on. Without a new one, only their account does. */
create function private.change_key(pair uuid, key text) returns void language sql security definer set search_path = '' as $$
  insert into private.old_links (link, pair) select p.link, p.id from private.pairs p where p.id = change_key.pair and p.link is not null and p.link is distinct from change_key.key on conflict do nothing;
  update private.pairs p set link = change_key.key where p.id = change_key.pair;
$$;
/** What a link that doesn't open is told: that it was answered, or nothing at all. Never whose it was. */
create function private.not_open(link text) returns jsonb language sql stable security definer set search_path = '' as $$
  select '{"no": "answered"}'::jsonb from private.old_links l join private.pairs p on p.id = l.pair where l.link = not_open.link and p.state <> 'over' and p.until > now()
$$;

/** Someone with an account takes the invitation. From then on only their account opens it, and the link opens nothing. Only while it is asked: once a friend has said yes, nobody else can come in their place. */
create function public.take_invitation(link text, me text, shares boolean, shows text[], quiet_ok boolean, zone text) returns jsonb language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare p private.pairs; s private.pair_sides := private.my_side();
begin
  -- They took it already, and only our answer was lost.
  if s.side = 'buddy' and exists (select 1 from private.old_links l where l.link = take_invitation.link and l.pair = s.pair) then return '{"ok": true}'; end if;
  select * into p from private.pairs x where x.link = take_invitation.link and x.state = 'asked' and x.until > now();
  if not found then return coalesce(private.not_open(take_invitation.link), '{"no": "nothing"}'); end if;
  if p.person = private.me() then return '{"no": "own"}'; end if;
  -- Before the other pair is held: two people who take each other's invitation would wait for one another for good.
  if s.pair is not null then return '{"no": "busy"}'; end if;
  select * into p from private.pairs x where x.link = take_invitation.link and x.state = 'asked' for update;
  if not found then return coalesce(private.not_open(take_invitation.link), '{"no": "nothing"}'); end if;
  if take_invitation.shares then perform private.must_agree(); end if;
  update private.pair_sides x set who = private.me(), name = take_invitation.me, named_at = case when p.yes_at is not null then now() end, shares = take_invitation.shares, shows = case when take_invitation.shares then take_invitation.shows else '{}' end,
    quiet_ok = take_invitation.shares and take_invitation.quiet_ok, zone = case when private.is_zone(take_invitation.zone) then take_invitation.zone else x.zone end
  where x.pair = p.id and x.side = 'buddy';
  perform private.change_key(p.id, null);
  perform private.begin_pair(p.id);
  return '{"ok": true}';
exception when unique_violation then return '{"no": "busy"}';
end $$;

-- For whoever holds the link, and after the yes the key. Our server alone may ask, with the one-way code of it. A link that isn't there, ran out or was stopped all give nothing. One that was answered says that, and nothing else.

/** Finds the pair behind a link, holds it still, and counts the use. */
create function private.open_link(link text, door text, a_minute int, a_day int, out pair uuid, out often boolean) language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare t timestamptz := clock_timestamp(); u private.link_uses;
begin
  select p.id into pair from private.pairs p where p.link = open_link.link and p.state <> 'over' and p.until > now() for update;
  if not found then return; end if;
  insert into private.link_uses as x (pair, door, minute_at, in_minute, day_at, in_day) values (open_link.pair, open_link.door, t, 1, t, 1)
  on conflict (pair, door) do update set
    in_minute = case when x.minute_at > t - interval '1 minute' then x.in_minute + 1 else 1 end, minute_at = case when x.minute_at > t - interval '1 minute' then x.minute_at else t end,
    in_day = case when x.day_at > t - interval '1 day' then x.in_day + 1 else 1 end, day_at = case when x.day_at > t - interval '1 day' then x.day_at else t end
  returning * into u;
  often := u.in_minute > a_minute or u.in_day > a_day;
end $$;

/** Before the yes: who asks, and what would be seen, with no day in it. After it: what they see. */
create function private.link_view(pair uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select case p.state when 'asked' then jsonb_build_object('state', 'asked', 'from', s.name, 'you', b.name, 'shows', to_jsonb(s.shows), 'quiet_ok', s.quiet_ok, 'language', p.language, 'until', p.until)
    else jsonb_build_object('state', 'on', 'you', b.name, 'until', p.until, 'them', private.shown(p.id, 'person')) || private.between_them(p.id, 'buddy') end
  from private.pairs p join private.pair_sides s on s.pair = p.id and s.side = 'person' join private.pair_sides b on b.pair = p.id and b.side = 'buddy' where p.id = link_view.pair
$$;

create function public.link_look(link text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare o record;
begin
  select * into o from private.open_link(link_look.link, 'with', 30, 600);
  return case when o.pair is null then private.not_open(link_look.link) when o.often then '{"no": "often"}'::jsonb else private.link_view(o.pair) end;
end $$;
/**
 * Yes, I'll be the buddy. The device brings a key of its own, and from now on that opens it and the link that was sent doesn't, on whichever phone it is. A second yes changes nothing.
 * When only our answer was lost, the same device asks again with the same key, and sees what it should have seen. Nobody else can: they'd need the key.
 */
create function public.link_yes(link text, key text, name text, zone text) returns jsonb language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare o record; p private.pairs;
begin
  if link_yes.key is null or link_yes.key = link_yes.link then raise exception 'A yes brings a key of its own.' using errcode = 'invalid_parameter_value'; end if;
  select * into o from private.open_link(link_yes.link, 'with', 30, 600);
  if o.pair is null then
    return case when exists (select 1 from private.old_links l join private.pairs x on x.id = l.pair and x.link = link_yes.key where l.link = link_yes.link) then public.link_look(link_yes.key) else private.not_open(link_yes.link) end;
  end if;
  if o.often then return '{"no": "often"}'; end if;
  select * into p from private.pairs x where x.id = o.pair;
  if p.state = 'asked' then
    update private.pair_sides s set name = coalesce(link_yes.name, s.name), named_at = case when p.yes_at is not null then now() end, zone = case when private.is_zone(link_yes.zone) then link_yes.zone else s.zone end
    where s.pair = o.pair and s.side = 'buddy';
    perform private.change_key(o.pair, link_yes.key);
    perform private.begin_pair(o.pair);
  end if;
  return private.link_view(o.pair);
end $$;
create function public.link_nudge(link text, what text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare o record; sent jsonb;
begin
  select * into o from private.open_link(link_nudge.link, 'with', 30, 600);
  if o.pair is null then return private.not_open(link_nudge.link); end if; if o.often then return '{"no": "often"}'; end if;
  sent := private.send_nudge(o.pair, 'buddy', link_nudge.what);
  return case when sent ? 'no' then sent else private.link_view(o.pair) || jsonb_build_object('sent', sent -> 'id') end;
end $$;
create function public.link_saw(link text, ids uuid[]) returns jsonb language plpgsql security definer set search_path = '' as $$
declare o record;
begin
  select * into o from private.open_link(link_saw.link, 'with', 30, 600);
  if o.pair is null then return private.not_open(link_saw.link); end if; if o.often then return '{"no": "often"}'; end if;
  perform private.saw(o.pair, 'buddy', link_saw.ids);
  return case when (select p.state from private.pairs p where p.id = o.pair) = 'on' then private.link_view(o.pair) else '{"no": "none"}'::jsonb end;
end $$;
/** Stopping always works, however often the link was used today. */
create function public.link_stop(link text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare o record;
begin
  select * into o from private.open_link(link_stop.link, 'with', 30, 600);
  if o.pair is null then return private.not_open(link_stop.link); end if;
  perform private.end_pair(o.pair, 'buddy');
  return '{"state": "over"}';
end $$;

-- What goes along with the rest of the record.

/** Taking back the yes for health data ends the showing too. Otherwise a buddy would go on reading "not yet" about somebody who stopped sending. */
create function private.stop_showing() returns trigger language plpgsql security definer set search_path = '' as $$
declare s private.pair_sides;
begin
  select * into s from private.pair_sides x where x.who = new.person_id;
  if s.side = 'person' then perform private.end_pair(s.pair, 'person');
  elsif s.shares then
    update private.pair_sides x set shares = false, shows = '{}', quiet_ok = false, since = null, plan = '{}', last = null where x.pair = s.pair and x.side = s.side;
    delete from private.pair_days d where d.pair = s.pair and d.side = s.side;
  end if;
  return null;
end $$;
create trigger stop_showing after update of withdrawn_at on public.consents for each row when (new.what = 'health' and new.withdrawn_at is not null) execute function private.stop_showing();

/** What this file adds to someone's download. Later files add theirs by replacing it. The other person's name isn't in it: that is theirs. */
create function private.more_of(me uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'buddy', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'side', s.side, 'state', p.state, 'name', s.name, 'shares', s.shares, 'shows', to_jsonb(s.shows), 'quiet_ok', s.quiet_ok, 'plan', to_jsonb(s.plan), 'last', s.last, 'until', p.until, 'made_at', p.made_at))
      from private.pair_sides s join private.pairs p on p.id = s.pair where s.who = more_of.me), '[]'),
    'buddy_days', coalesce((select jsonb_agg(jsonb_build_object('day', d.day, 'what', d.what) order by d.day) from private.pair_days d join private.pair_sides s on s.pair = d.pair and s.side = d.side where s.who = more_of.me), '[]'),
    'buddy_nudges', coalesce((select jsonb_agg(jsonb_build_object('id', n.id, 'what', n.what, 'day', n.day, 'sent', n.side = s.side, 'made_at', n.made_at) order by n.made_at) from private.nudges n join private.pair_sides s on s.pair = n.pair where s.who = more_of.me), '[]'))
$$;
/** As before, and what is kept in tables nobody can reach. */
create or replace function public.everything() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare t text; rows jsonb; found_all jsonb := '{}';
begin
  if auth.uid() is null then raise exception 'Nobody is signed in.' using errcode = 'insufficient_privilege'; end if;
  -- Reads the list of tables from the database itself, so a table added later can't be forgotten here.
  for t in
    select c.relname from pg_catalog.pg_class c join pg_catalog.pg_attribute a on a.attrelid = c.oid and a.attname = 'person_id' and not a.attisdropped
    where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' order by c.relname
  loop
    -- Words past their 30 days are gone for everybody, even on a night when the wipe didn't run.
    execute format('select coalesce(jsonb_agg(to_jsonb(x) order by x.made_at), ''[]'') from public.%I x where x.person_id = $1 %s', t,
      case when t = 'turns' then 'and x.server_at > now() - interval ''30 days''' end) into rows using auth.uid();
    found_all := found_all || jsonb_build_object(t, rows);
  end loop;
  return found_all || private.more_of(auth.uid());
end $$;

/** Each night: links that ran out, what is left of pairs that ended a week ago, and nudges and days nobody looks at any more. Later files add theirs by replacing it. */
create function private.tidy_pairs() returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.end_pair(p.id, 'time') from private.pairs p where p.state <> 'over' and p.until <= now();
  delete from private.pairs p where p.state = 'over' and p.over_at < now() - interval '7 days';
  delete from private.nudges n where n.made_at < now() - interval '14 days';
  delete from private.pair_days d where d.day < current_date - 15 and d.day <> coalesce((select max(m.day) from private.pair_days m where m.pair = d.pair and m.side = d.side and m.what = 'moved'), '-infinity');
end $$;
create or replace function private.forget_old_visitors() returns void language plpgsql security definer set search_path = '' as $$
begin
  delete from private.call_counts where scope = 'visitor' and day < (now() at time zone 'Asia/Kolkata')::date - 1;
  delete from private.call_holds where made_at < now() - interval '2 days';
  delete from private.evenings where made_at < now() - interval '2 days';
  perform private.tidy_pairs();
end $$;

-- `delete_everything()` stays as it is. It removes the person from auth.users, and all of the above hangs from there: the pairs they made, their side of any pair, and with it the pair. The tests hold it to that.

-- Leave to use the helpers goes to nobody new.
revoke execute on all functions in schema private from public;
revoke execute on function private.is_name(text), private.today_in(text), private.end_pair(uuid, text), private.end_with_side(), private.me(), private.must_agree(), private.my_side(), private.quiet_since(date, date, date[]), private.quiet_side(private.pair_sides),
  private.shown(uuid, text), private.other(text), private.pair_day(uuid), private.may_send(uuid, text), private.between_them(uuid, text), private.send_nudge(uuid, text, text), private.saw(uuid, text, uuid[]), private.begin_pair(uuid),
  private.change_key(uuid, text), private.not_open(text), private.open_link(text, text, int, int), private.link_view(uuid), private.stop_showing(), private.more_of(uuid), private.tidy_pairs() from anon, authenticated, service_role;
revoke execute on function public.my_buddy(), public.invite_buddy(text, text, text, text[], boolean, text, text), public.new_buddy_link(text), public.change_buddy(jsonb), public.show_buddy(jsonb), public.nudge_buddy(text), public.saw_nudges(uuid[]), public.stop_buddy(),
  public.take_invitation(text, text, boolean, text[], boolean, text) from public, anon, service_role;
grant execute on function public.my_buddy(), public.invite_buddy(text, text, text, text[], boolean, text, text), public.new_buddy_link(text), public.change_buddy(jsonb), public.show_buddy(jsonb), public.nudge_buddy(text), public.saw_nudges(uuid[]), public.stop_buddy(),
  public.take_invitation(text, text, boolean, text[], boolean, text) to authenticated;
revoke execute on function public.link_look(text), public.link_yes(text, text, text, text), public.link_nudge(text, text), public.link_saw(text, uuid[]), public.link_stop(text) from public, anon, authenticated;
grant execute on function public.link_look(text), public.link_yes(text, text, text, text), public.link_nudge(text, text), public.link_saw(text, uuid[]), public.link_stop(text) to service_role;
