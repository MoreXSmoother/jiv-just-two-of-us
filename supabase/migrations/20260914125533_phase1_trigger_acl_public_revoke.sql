-- Trigger-only functions must not be executable by any client role.
REVOKE EXECUTE ON FUNCTION public.broadcast_chat_message() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.broadcast_chat_reaction() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.notify_on_message() FROM PUBLIC;
