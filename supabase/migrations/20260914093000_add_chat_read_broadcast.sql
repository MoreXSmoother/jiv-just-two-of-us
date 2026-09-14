-- Broadcast read receipts from the database so seen state does not depend on a
-- client-side Broadcast send succeeding.
create or replace function public.broadcast_chat_read()
returns trigger
language plpgsql
security definer
set search_path = public, realtime, pg_temp
as $$
declare
  v_pair_id uuid;
  v_read_at timestamptz;
begin
  select m.pair_id into v_pair_id
  from public.messages m
  where m.id = new.message_id;

  if v_pair_id is null then
    return new;
  end if;

  v_read_at := coalesce(new.read_at, clock_timestamp());

  perform realtime.send(
    jsonb_build_object(
      'userId', new.user_id,
      'messageIds', jsonb_build_array(new.message_id),
      'readAt', v_read_at
    ),
    'message_read',
    'chat:' || v_pair_id::text,
    true
  );

  return new;
end;
$$;

drop trigger if exists chat_message_read_realtime_trigger on public.message_reads;
create trigger chat_message_read_realtime_trigger
after insert or update on public.message_reads
for each row execute function public.broadcast_chat_read();

revoke all on function public.broadcast_chat_read() from public, anon, authenticated;
grant execute on function public.broadcast_chat_read() to service_role;
