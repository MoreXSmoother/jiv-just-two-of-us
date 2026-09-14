-- Intentional RPC/RLS helpers remain available only to authenticated clients.
REVOKE EXECUTE ON FUNCTION public.broadcast_chat_activity(boolean) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.create_pair(date) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.current_pair_id() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.join_pair_by_code(text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.partner_cycle_summary() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.user_in_pair(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.broadcast_chat_activity(boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_pair(date) TO authenticated;
GRANT EXECUTE ON FUNCTION public.current_pair_id() TO authenticated;
GRANT EXECUTE ON FUNCTION public.join_pair_by_code(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.partner_cycle_summary() TO authenticated;
GRANT EXECUTE ON FUNCTION public.user_in_pair(uuid) TO authenticated;
