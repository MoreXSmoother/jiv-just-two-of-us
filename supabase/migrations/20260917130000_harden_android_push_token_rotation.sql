-- Keep one current Android FCM registration per user.
-- Jiv currently targets one active Android app installation per account; stale
-- registrations otherwise accumulate and make every send fan out to expired
-- FCM tokens, producing misleading UNREGISTERED failures.
CREATE OR REPLACE FUNCTION public.register_push_token(
  p_token text,
  p_platform text DEFAULT 'android',
  p_app_version text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
begin
  if auth.uid() is null then
    raise exception 'not authenticated';
  end if;

  if p_token is null or length(trim(p_token)) = 0 then
    raise exception 'invalid token';
  end if;

  if p_platform <> 'android' then
    raise exception 'unsupported platform';
  end if;

  -- A new FCM registration supersedes the previous Android registration for
  -- this account. This removes tokens invalidated by Firebase/app reinstall.
  delete from public.push_tokens
  where user_id = auth.uid()
    and platform = p_platform
    and token <> p_token;

  insert into public.push_tokens (token, user_id, platform, app_version)
  values (p_token, auth.uid(), p_platform, p_app_version)
  on conflict (token) do update set
    user_id = excluded.user_id,
    platform = excluded.platform,
    app_version = excluded.app_version,
    updated_at = now();
end;
$function$;
