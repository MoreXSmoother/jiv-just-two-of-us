create table if not exists public.push_tokens (
  token text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  platform text not null check (platform in ('android')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists push_tokens_user_idx on public.push_tokens (user_id);

alter table public.push_tokens enable row level security;

drop policy if exists "read own push tokens" on public.push_tokens;
drop policy if exists "insert own push tokens" on public.push_tokens;
drop policy if exists "update own push tokens" on public.push_tokens;
drop policy if exists "delete own push tokens" on public.push_tokens;

create policy "read own push tokens" on public.push_tokens for select to authenticated using (user_id = auth.uid());
create policy "insert own push tokens" on public.push_tokens for insert to authenticated with check (user_id = auth.uid());
create policy "update own push tokens" on public.push_tokens for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "delete own push tokens" on public.push_tokens for delete to authenticated using (user_id = auth.uid());

grant select, insert, update, delete on public.push_tokens to authenticated;
grant all on public.push_tokens to service_role;

create or replace function public.touch_push_token_updated_at()
returns trigger language plpgsql security invoker set search_path = public as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists push_tokens_touch_updated_at on public.push_tokens;
create trigger push_tokens_touch_updated_at before update on public.push_tokens for each row execute function public.touch_push_token_updated_at();