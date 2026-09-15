-- Security/privacy hardening for Jiv.
-- Cycle data is retained for possible future re-evaluation, but public/API access is disabled.

-- Keep Storage buckets explicit and bounded. The Memories bucket is required by the
-- existing memory upload flow and was missing from the live bucket list during audit.
insert into storage.buckets (id, name, public, file_size_limit)
values
  ('avatars', 'avatars', true, 5 * 1024 * 1024),
  ('chat-media', 'chat-media', false, 25 * 1024 * 1024),
  ('memories', 'memories', false, 10 * 1024 * 1024)
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit;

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
