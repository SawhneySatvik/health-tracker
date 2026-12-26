-- Your rights: take everything with you, or have it all gone. And what the night tidies away.

/** Everything the record holds about whoever asks, table by table, Mind included: it is theirs. The one general read that crosses the wall. */
create function public.everything() returns jsonb language plpgsql stable security definer set search_path = '' as $$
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
  return found_all;
end $$;

/**
 * Removes every row and the sign-in, at once. What calls cost stays, with nothing left to say whose they were.
 * Asking twice does no harm: the first answer may have been lost on the way back.
 */
create function public.delete_everything() returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); code text := private.code_of(me);
begin
  if me is null then raise exception 'Nobody is signed in.' using errcode = 'insufficient_privilege'; end if;
  update public.calls set who = null where who = code;
  delete from private.call_counts where scope = 'visitor' and name = code;
  update private.call_holds set visitor = '' where visitor = code;
  delete from auth.users where id = me;
end $$;

revoke execute on function public.everything(), public.delete_everything() from public, anon, service_role;
grant execute on function public.everything(), public.delete_everything() to authenticated;

-- Every night at 2 am in India. Supabase has pg_cron; the in-memory database used for tests doesn't.
do $$ begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron with schema pg_catalog;
    perform cron.schedule('wipe_old_words', '30 20 * * *', 'select public.wipe_old_words()');
    perform cron.schedule('forget_old_visitors', '35 20 * * *', 'select private.forget_old_visitors()');
  else
    raise notice 'No pg_cron here: nothing will wipe old words each night until something calls wipe_old_words().';
  end if;
end $$;
