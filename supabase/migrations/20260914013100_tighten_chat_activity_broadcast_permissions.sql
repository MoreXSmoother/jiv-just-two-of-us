-- Keep the activity RPC authenticated-only even on projects with function default grants.
revoke execute on function public.broadcast_chat_activity(boolean) from anon;
grant execute on function public.broadcast_chat_activity(boolean) to authenticated;
