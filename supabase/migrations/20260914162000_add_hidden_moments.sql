create table if not exists public.hidden_moments (
  id uuid primary key default gen_random_uuid(),
  pair_id uuid not null references public.pairs(id) on delete cascade,
  author_id uuid not null references auth.users(id) on delete cascade,
  content text not null check (char_length(content) between 1 and 500),
  revealed_at timestamptz,
  created_at timestamptz not null default timezone('utc'::text, now())
);

create index if not exists hidden_moments_pair_created_idx on public.hidden_moments(pair_id, created_at desc);
create index if not exists hidden_moments_author_idx on public.hidden_moments(author_id);
create index if not exists hidden_moments_revealed_idx on public.hidden_moments(pair_id, revealed_at);

alter table public.hidden_moments enable row level security;
revoke all on table public.hidden_moments from anon;
grant select, insert, update, delete on table public.hidden_moments to authenticated;

drop policy if exists "hidden moments select" on public.hidden_moments;
drop policy if exists "hidden moments insert" on public.hidden_moments;
drop policy if exists "hidden moments update" on public.hidden_moments;
drop policy if exists "hidden moments delete" on public.hidden_moments;

create policy "hidden moments select"
on public.hidden_moments for select to authenticated
using (
  (select auth.uid()) = author_id
  or (revealed_at is not null and (select public.user_in_pair(pair_id)))
);

create policy "hidden moments insert"
on public.hidden_moments for insert to authenticated
with check (
  (select auth.uid()) = author_id
  and (select public.user_in_pair(pair_id))
);

create policy "hidden moments update"
on public.hidden_moments for update to authenticated
using ((select auth.uid()) = author_id)
with check (
  (select auth.uid()) = author_id
  and (select public.user_in_pair(pair_id))
);

create policy "hidden moments delete"
on public.hidden_moments for delete to authenticated
using ((select auth.uid()) = author_id);
