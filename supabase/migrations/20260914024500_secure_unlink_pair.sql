-- Pair membership may only change through controlled pairing/unlink flows.
create or replace function public.enforce_pair_capacity()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.pair_id is not distinct from old.pair_id then
    return new;
  end if;

  if current_setting('jiv.allow_pair_change', true) is distinct from 'on' then
    raise exception 'Pair membership can only be changed through the pairing flow.';
  end if;

  if new.pair_id is not null and (select count(*) from public.profiles where pair_id = new.pair_id) >= 2 then
    raise exception 'This space already has two people in it.';
  end if;

  return new;
end;
$$;

revoke all on function public.enforce_pair_capacity() from public, anon, authenticated;

-- Called only by the trusted server after a fresh identity verification.
create or replace function public.unlink_pair_admin(_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'Not allowed';
  end if;

  perform set_config('jiv.allow_pair_change', 'on', true);
  update public.profiles set pair_id = null where id = _user_id;
  perform set_config('jiv.allow_pair_change', 'off', true);
end;
$$;

revoke all on function public.unlink_pair_admin(uuid) from public, anon, authenticated;
grant execute on function public.unlink_pair_admin(uuid) to service_role;
