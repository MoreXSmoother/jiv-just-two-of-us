-- Reliable Living Doll activity signals.
-- Presence remains the instant path; this server broadcast heartbeat is the fallback.
create or replace function public.broadcast_chat_activity(_typing boolean default false)
returns void
language plpgsql
security definer
set search_path = public, realtime, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_pair_id uuid;
begin
  if v_user_id is null then
    raise exception 'Not authenticated';
  end if;

  select p.pair_id
    into v_pair_id
  from public.profiles p
  where p.id = v_user_id;

  if v_pair_id is null then
    return;
  end if;

  perform realtime.send(
    jsonb_build_object(
      'userId', v_user_id,
      'typing', coalesce(_typing, false),
      'activeAt', clock_timestamp()
    ),
    'activity',
    'chat:' || v_pair_id::text,
    true
  );
end;
$$;

revoke all on function public.broadcast_chat_activity(boolean) from public;
grant execute on function public.broadcast_chat_activity(boolean) to authenticated;
