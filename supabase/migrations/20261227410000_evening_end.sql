-- One person can have two evening talks that nobody ended within the same hour: one just before 4 in the morning, and one just after.
-- Ending used to fail then. Now it ends the newest, and the older one stays counted in full, like every talk that nobody ends.
create or replace function public.end_evening(who text) returns jsonb language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare e private.evenings; h private.call_holds;
begin
  update private.evenings set ended_at = clock_timestamp()
  where who = end_evening.who and ended_at is null and began_at = (
    select began_at from private.evenings where who = end_evening.who and ended_at is null and began_at > clock_timestamp() - interval '1 hour' order by began_at desc limit 1 for update
  ) returning * into e;
  if not found then return null; end if;
  select * into h from private.call_holds where id = e.hold;
  return jsonb_build_object('hold', case when h.id is null then null else to_jsonb(h) - 'made_at' end, 'seconds', extract(epoch from e.ended_at - e.began_at));
end $$;
