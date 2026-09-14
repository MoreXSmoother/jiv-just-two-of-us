-- Final Phase 1 ACL cleanup: helper functions are authenticated-only.
REVOKE EXECUTE ON FUNCTION public.partner_cycle_summary() FROM anon;
REVOKE EXECUTE ON FUNCTION public.user_in_pair(uuid) FROM anon;
