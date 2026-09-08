
REVOKE EXECUTE ON FUNCTION public.partner_cycle_summary() FROM anon, public;
REVOKE EXECUTE ON FUNCTION public.ensure_cycle_reminder() FROM anon, public;
GRANT EXECUTE ON FUNCTION public.partner_cycle_summary() TO authenticated;
GRANT EXECUTE ON FUNCTION public.ensure_cycle_reminder() TO authenticated;
