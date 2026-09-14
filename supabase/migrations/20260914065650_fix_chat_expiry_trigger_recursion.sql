-- Prevent the expiry cleanup trigger from recursively updating messages forever.
CREATE OR REPLACE FUNCTION public.purge_expired_chat_messages()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public', 'pg_temp'
AS $$
begin
  if pg_trigger_depth() > 1 then
    return null;
  end if;

  update public.messages
  set body = '', media_path = null, media_type = null, media_name = null,
      deleted_at = coalesce(deleted_at, now())
  where expires_at is not null
    and expires_at <= now()
    and deleted_at is null;

  return null;
end;
$$;
