CREATE OR REPLACE FUNCTION public.has_daily_answer(_pair_id uuid, _day date)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.daily_answers
     WHERE pair_id = _pair_id
       AND user_id = auth.uid()
       AND day = _day
  )
$$;

REVOKE ALL ON FUNCTION public.has_daily_answer(uuid, date) FROM public;
GRANT EXECUTE ON FUNCTION public.has_daily_answer(uuid, date) TO authenticated;

DROP POLICY IF EXISTS "read partner daily answer after answering" ON public.daily_answers;

CREATE POLICY "read partner daily answer after answering"
ON public.daily_answers
FOR SELECT
TO authenticated
USING (
  pair_id = public.current_pair_id()
  AND user_id <> auth.uid()
  AND public.has_daily_answer(pair_id, day)
);