-- Final launch hardening: pin trigger search_path and remove redundant
-- permissive message UPDATE/DELETE policies left by earlier migrations.
ALTER FUNCTION public.sync_cycle_settings_user_id()
  SET search_path = public, pg_temp;

DROP POLICY IF EXISTS "messages_delete_pair" ON public.messages;
DROP POLICY IF EXISTS "messages_update_pair" ON public.messages;
