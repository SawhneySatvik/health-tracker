-- A voice from home: someone in the family lends their voice, and it cheers the person on with a few fixed lines.
-- What the speaker said yes to belongs to the person, and stands with their other things. The number Sarvam knows the voice by does not.
-- It is kept apart, where no person's token and no download can reach it, and it outlives the account until Sarvam has really deleted the voice.

create table public.voices (
  id uuid not null default gen_random_uuid() unique,
  person_id uuid not null references auth.users (id) on delete cascade,
  speaker text not null check (length(speaker) between 2 and 40),
  for_whom text not null check (length(for_whom) between 2 and 40),
  language text not null check (language in ('en', 'hi', 'bn', 'ta', 'te', 'mr', 'gu', 'kn', 'ml', 'pa', 'od')),
  -- The sentence they read aloud, as it stood on the screen.
  words text not null check (length(words) between 20 and 600),
  given_at timestamptz not null default now(),
  -- From this moment the voice is silent. The row goes once Sarvam has deleted its part.
  withdrawn_at timestamptz,
  made_at timestamptz not null default now(),
  server_at timestamptz not null default now(),
  primary key (person_id, id)
);
create unique index one_voice_each on public.voices (person_id) where withdrawn_at is null;

create table private.voices_at_sarvam (
  -- The same as in public.voices, on purpose without a tie to it: this row has to stay when that one goes.
  id uuid primary key,
  sarvam_id text not null unique check (length(sarvam_id) between 1 and 200),
  -- To be deleted at Sarvam. Empty while the voice may be used.
  delete_since timestamptz,
  tried_at timestamptz
);
create index voices_to_delete on private.voices_at_sarvam (tried_at) where delete_since is not null;

-- Numbers a speaker has read aloud, or tried to. Each counts once, on every copy of our server.
create table private.used_numbers (
  mark text primary key check (length(mark) between 16 and 100),
  until timestamptz not null
);

/** However a voice goes, taken back, replaced by another or gone with the whole account, Sarvam's part is marked to be deleted. */
create function private.let_voice_go() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'DELETE' or new.withdrawn_at is not null then
    update private.voices_at_sarvam set delete_since = coalesce(delete_since, now()) where id = old.id;
  end if;
  return null;
end $$;
create trigger let_voice_go after update or delete on public.voices for each row execute function private.let_voice_go();
create trigger stamp before insert or update on public.voices for each row execute function private.stamp();

alter table public.voices enable row level security;
alter table private.voices_at_sarvam enable row level security;
alter table private.used_numbers enable row level security;
revoke all on public.voices from public, anon, authenticated;
revoke all on private.voices_at_sarvam, private.used_numbers from public, anon, authenticated, service_role;
grant all on public.voices to service_role;
-- A person may read their own. Only our server adds one, after it has heard the yes: a row a person could write would be a yes nobody said.
grant select on public.voices to authenticated;
create policy own_read on public.voices for select to authenticated using (person_id = (select auth.uid()));

/**
 * Keeps a voice that was just made, in the place of an older one. It starts out marked to be deleted, and the mark goes only when everything else is right.
 * So a voice made for someone who deleted their account meanwhile isn't forgotten at Sarvam. Gives null then.
 */
create function public.keep_voice(person uuid, sarvam_id text, speaker text, for_whom text, language text, words text) returns uuid language plpgsql security definer set search_path = '' as $$
declare new_id uuid := gen_random_uuid();
begin
  insert into private.voices_at_sarvam (id, sarvam_id, delete_since) values (new_id, keep_voice.sarvam_id, now());
  begin
    perform pg_advisory_xact_lock(hashtextextended(person::text, 0));
    update public.voices v set withdrawn_at = now() where v.person_id = person and v.withdrawn_at is null;
    insert into public.voices (id, person_id, speaker, for_whom, language, words) values (new_id, person, keep_voice.speaker, keep_voice.for_whom, keep_voice.language, keep_voice.words);
  exception when integrity_constraint_violation then return null;
  end;
  update private.voices_at_sarvam v set delete_since = null where v.id = new_id;
  return new_id;
end $$;

/** The voice someone may hear now, and whether an older one still waits to be deleted at Sarvam. */
create function public.voice_of(person uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'voice', (select jsonb_build_object('id', v.id, 'sarvam_id', s.sarvam_id, 'speaker', v.speaker, 'for_whom', v.for_whom, 'language', v.language, 'given_at', v.given_at)
      from public.voices v join private.voices_at_sarvam s on s.id = v.id and s.delete_since is null where v.person_id = person and v.withdrawn_at is null),
    'leaving', exists (select 1 from public.voices v where v.person_id = person and v.withdrawn_at is not null))
$$;

/** Takes the yes back. Says whether there was one. */
create function public.drop_voice(person uuid) returns boolean language plpgsql security definer set search_path = '' as $$
begin
  update public.voices v set withdrawn_at = now() where v.person_id = person and v.withdrawn_at is null;
  return found;
end $$;

/** Voices Sarvam still has to delete, the one that waited longest first. Each is handed out once a minute at most, so two copies of our server don't both ask. */
create function public.voices_to_delete(how_many int default 5) returns jsonb language sql volatile security definer set search_path = '' as $$
  with next as (
    select v.id from private.voices_at_sarvam v where v.delete_since is not null and (v.tried_at is null or v.tried_at < now() - interval '1 minute')
    order by v.tried_at nulls first, v.delete_since limit least(greatest(how_many, 1), 20) for update skip locked
  ), taken as (
    update private.voices_at_sarvam v set tried_at = now() from next where v.id = next.id returning v.id, v.sarvam_id
  )
  select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'sarvam_id', t.sarvam_id)), '[]') from taken t
$$;

/** Sarvam has deleted it. Nothing about it is left here. One that may still be used can't be forgotten this way. */
create function public.voice_deleted(voice uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  delete from private.voices_at_sarvam v where v.id = voice and v.delete_since is not null;
  if found then delete from public.voices v where v.id = voice; end if;
end $$;

/** True the first time a number is used, and never again. */
create function public.use_number(mark text, until timestamptz) returns boolean language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
begin
  delete from private.used_numbers n where n.until < now() - interval '1 hour';
  insert into private.used_numbers (mark, until) values (use_number.mark, use_number.until) on conflict do nothing;
  return found;
end $$;

revoke execute on all functions in schema private from public;
revoke execute on function public.keep_voice(uuid, text, text, text, text, text), public.voice_of(uuid), public.drop_voice(uuid), public.voices_to_delete(int), public.voice_deleted(uuid), public.use_number(text, timestamptz) from public, anon, authenticated;
grant execute on function public.keep_voice(uuid, text, text, text, text, text), public.voice_of(uuid), public.drop_voice(uuid), public.voices_to_delete(int), public.voice_deleted(uuid), public.use_number(text, timestamptz) to service_role;
