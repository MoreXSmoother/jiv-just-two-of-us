-- Security/privacy hardening for Jiv.
-- Cycle data is retained for possible future re-evaluation, but public/API access is disabled.

-- Keep Storage buckets explicit and bounded. The Memories bucket is required by the
-- existing memory upload flow and was missing from the live bucket list during audit.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('avatars', 'avatars', true, 5 * 1024 * 1024, array['image/jpeg','image/png','image/webp']),
  ('chat-media', 'chat-media', false, 25 * 1024 * 1024, null),
  ('memories', 'memories', false, 10 * 1024 * 1024, array['image/jpeg','image/png','image/webp','image/gif']))
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- New invite codes get 48 bits of entropy instead of the old 32-bit default.
-- Existing codes remain unchanged so current invites do not break.
alter table public.pairs
  alter column invite_code set default upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12));

-- Cycle Tracking is intentionally unavailable while the product is minors-capable.
-- Keep the tables/data in place, but prevent direct Data API access by client roles.
revoke all on table public.cycle_entries from anon, authenticated;
revoke all on table public.cycle_settings from anon, authenticated;

-- Disable client execution of cycle-related RPCs, regardless of their argument signature.
do $$
declare
  fn regprocedure;
begin
  for fn in
    select p.oid::regprocedure
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in ('partner_cycle_summary', 'ensure_cycle_reminder')
  loop
    execute format('revoke execute on function %s from public, anon, authenticated', fn);
  end loop;
end $$;

-- Trigger-only helpers do not need Data API EXECUTE privileges.
revoke execute on function public.broadcast_chat_message() from public, anon, authenticated;
revoke execute on function public.broadcast_chat_reaction() from public, anon, authenticated;
revoke execute on function public.broadcast_chat_read() from public, anon, authenticated;
revoke execute on function public.enforce_pair_capacity() from public, anon, authenticated;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.notify_on_message() from public, anon, authenticated;
revoke execute on function public.purge_expired_chat_messages() from public, anon, authenticated;
revoke execute on function public.prevent_created_by_change() from public, anon, authenticated;
revoke execute on function public.prevent_owner_field_change() from public, anon, authenticated;
revoke execute on function public.sync_cycle_settings_user_id() from public, anon, authenticated;
revoke execute on function public.sync_plan_events_date() from public, anon, authenticated;
revoke execute on function public.sync_us_dates_on_date() from public, anon, authenticated;
revoke execute on function public.touch_updated_at() from public, anon, authenticated;

-- The app creates pairs through the guarded RPC, not by direct table INSERT.
-- Remove the broad INSERT path so clients cannot create arbitrary orphan spaces.
revoke insert on table public.pairs from anon, authenticated;

-- The app is authenticated-only. Remove anonymous Data API table access entirely.
do $$
declare
  rel regclass;
begin
  for rel in
    select c.oid::regclass
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relkind in ('r','p')
  loop
    execute format('revoke all on table %s from anon', rel);
  end loop;
end $$;

-- The client only needs DML/SELECT on these tables; REFERENCES/TRIGGER/TRUNCATE
-- are not application privileges and should not be exposed through the Data API.
do $$
declare
  rel regclass;
begin
  for rel in
    select c.oid::regclass
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relkind in ('r','p')
  loop
    execute format('revoke references, trigger, truncate on table %s from authenticated', rel);
  end loop;
end $$;

-- Prevent future migrations from accidentally restoring anonymous table access.
alter default privileges in schema public revoke all on tables from anon;
alter default privileges in schema public revoke all on sequences from anon;
alter default privileges in schema public revoke execute on functions from public;

-- Love Letters are private time capsules: only the author may edit/delete, and
-- a recipient cannot see the letter until its delivery time. This closes the
-- previous policy gap where a partner could read drafts/future metadata or alter
-- another person's letter via direct API calls.
drop policy if exists love_letters_delete_pair on public.love_letters;
drop policy if exists love_letters_update_pair on public.love_letters;
drop policy if exists love_letters_select_pair on public.love_letters;

create policy love_letters_select_pair on public.love_letters
for select to authenticated
using (
  (select current_pair_id()) = pair_id
  and (
    author_id = (select auth.uid())
    or sender_id = (select auth.uid())
    or (deliver_at is not null and deliver_at <= now())
  )
);

create policy love_letters_update_own on public.love_letters
for update to authenticated
using (
  (select current_pair_id()) = pair_id
  and (author_id = (select auth.uid()) or sender_id = (select auth.uid()))
)
with check (
  (select current_pair_id()) = pair_id
  and (author_id = (select auth.uid()) or sender_id = (select auth.uid()))
);

create policy love_letters_delete_own on public.love_letters
for delete to authenticated
using (
  (select current_pair_id()) = pair_id
  and (author_id = (select auth.uid()) or sender_id = (select auth.uid()))
);
