-- A friend with another phone. `new_buddy_link` takes the yes back until they say it again, and what hung from the old phone goes with its key: where it could be told of a nudge or a quiet day, and the round it was in.
-- It is here and not beside `new_buddy_link`, because these two tables come after that file.

create function private.key_was_replaced() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  delete from private.push_addresses a where a.pair = new.id and a.side = 'buddy';
  delete from private.together t where t.pair = new.id;
  return null;
end $$;
create trigger key_was_replaced after update of state on private.pairs for each row when (old.state = 'on' and new.state = 'asked') execute function private.key_was_replaced();

revoke execute on function private.key_was_replaced() from public, anon, authenticated, service_role;
