REVOKE ALL ON FUNCTION public.current_pair_id() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.join_pair_by_code(text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.enforce_pair_capacity() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.touch_updated_at() FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.current_pair_id() TO authenticated;
GRANT EXECUTE ON FUNCTION public.join_pair_by_code(text) TO authenticated;