create table if not exists public.call_sessions (
  id uuid primary key default gen_random_uuid(),
  pair_id uuid not null references public.pairs(id) on delete cascade,
  caller_id uuid not null references auth.users(id) on delete cascade,
  callee_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('voice','video')),
  status text not null default 'ringing' check (status in ('ringing','accepted','rejected','ended')),
  offer jsonb,
  answer jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '90 seconds'),
  ended_at timestamptz
);

create table if not exists public.call_ice_candidates (
  id uuid primary key default gen_random_uuid(),
  call_id uuid not null references public.call_sessions(id) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete cascade,
  candidate jsonb not null,
  created_at timestamptz not null default now()
);

create index if not exists call_sessions_pair_idx on public.call_sessions(pair_id, created_at desc);
create index if not exists call_sessions_callee_status_idx on public.call_sessions(callee_id, status, expires_at);
create index if not exists call_ice_candidates_call_idx on public.call_ice_candidates(call_id, created_at);

alter table public.call_sessions enable row level security;
alter table public.call_ice_candidates enable row level security;

drop policy if exists call_sessions_select on public.call_sessions;
create policy call_sessions_select on public.call_sessions
  for select to authenticated using (public.user_in_pair(pair_id));

 drop policy if exists call_sessions_insert on public.call_sessions;
create policy call_sessions_insert on public.call_sessions
  for insert to authenticated with check (
    caller_id = (select auth.uid())
    and public.user_in_pair(pair_id)
  );

 drop policy if exists call_sessions_update on public.call_sessions;
create policy call_sessions_update on public.call_sessions
  for update to authenticated using (public.user_in_pair(pair_id))
  with check (public.user_in_pair(pair_id));

 drop policy if exists call_ice_select on public.call_ice_candidates;
create policy call_ice_select on public.call_ice_candidates
  for select to authenticated using (
    exists (select 1 from public.call_sessions s where s.id = call_id and public.user_in_pair(s.pair_id))
  );

 drop policy if exists call_ice_insert on public.call_ice_candidates;
create policy call_ice_insert on public.call_ice_candidates
  for insert to authenticated with check (
    sender_id = (select auth.uid())
    and exists (select 1 from public.call_sessions s where s.id = call_id and public.user_in_pair(s.pair_id))
  );

alter table public.call_sessions replica identity full;
alter table public.call_ice_candidates replica identity full;
