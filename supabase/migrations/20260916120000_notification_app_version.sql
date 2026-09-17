alter table public.push_tokens
  add column if not exists app_version text;

create index if not exists push_tokens_user_platform_version_idx
  on public.push_tokens(user_id, platform, app_version);

create or replace function public.register_push_token(
  p_token text,
  p_platform text default 'android',
  p_app_version text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $function$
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

  delete from public.push_tokens
  where token = p_token and user_id <> auth.uid();

  insert into public.push_tokens (token, user_id, platform, app_version)
  values (p_token, auth.uid(), p_platform, p_app_version)
  on conflict (token) do update
    set user_id = excluded.user_id,
        platform = excluded.platform,
        app_version = excluded.app_version,
        updated_at = now();
end;
$function$;
