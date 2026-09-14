alter table public.messages
  add column if not exists pinned_at timestamptz;

alter table public.messages
  add column if not exists pinned_by uuid references auth.users(id);

create index if not exists messages_pair_pinned_at_idx
  on public.messages(pair_id, pinned_at)
  where pinned_at is not null;
