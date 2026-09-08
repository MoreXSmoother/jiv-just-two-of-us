
REVOKE ALL ON FUNCTION public.notify_partner(uuid,uuid,text,text,text,text,uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.notify_on_message() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.notify_on_memory() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.notify_on_mood() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.notify_on_plan_event() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.notify_on_goal() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.notify_on_task() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.notify_on_us_date() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.notify_on_fun_answer() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.notify_on_fun_challenge() FROM PUBLIC, anon, authenticated;
