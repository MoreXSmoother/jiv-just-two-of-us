alter table public.call_sessions
  add column if not exists connected_at timestamptz;

create index if not exists call_sessions_connected_idx
  on public.call_sessions (connected_at desc)
  where connected_at is not null;
