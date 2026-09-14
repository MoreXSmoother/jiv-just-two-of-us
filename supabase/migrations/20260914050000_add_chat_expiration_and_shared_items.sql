alter table public.messages add column if not exists expires_at timestamptz;
create index if not exists messages_pair_expires_idx on public.messages(pair_id, expires_at) where expires_at is not null;

create or replace function public.purge_expired_chat_messages()
returns trigger language plpgsql security definer
set search_path = public, pg_temp as $$
begin
  update public.messages
  set body = '', media_path = null, media_type = null, media_name = null,
      deleted_at = coalesce(deleted_at, now())
  where expires_at is not null and expires_at <= now() and deleted_at is null;
  return null;
end;
$$;

drop trigger if exists chat_expiration_cleanup on public.messages;
create trigger chat_expiration_cleanup after insert or update on public.messages
for each statement execute function public.purge_expired_chat_messages();
revoke execute on function public.purge_expired_chat_messages() from public, anon, authenticated;
