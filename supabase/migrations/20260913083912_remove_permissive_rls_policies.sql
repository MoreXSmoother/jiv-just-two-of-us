-- Remove legacy permissive policies that granted every authenticated user access to
-- shared/private application rows. The replacement policies below scope access to
-- the caller's current pair; existing purpose-specific policies are preserved.

DROP POLICY IF EXISTS "Allow all for authenticated users" ON public.daily_answers;
DROP POLICY IF EXISTS "Allow all for authenticated users" ON public.fun_answers;
DROP POLICY IF EXISTS "Allow all for authenticated users" ON public.fun_challenges;
DROP POLICY IF EXISTS "Allow all for authenticated users" ON public.love_letters;
DROP POLICY IF EXISTS "Allow all for authenticated users" ON public.messages;
DROP POLICY IF EXISTS "Allow all for authenticated users" ON public.plan_events;
DROP POLICY IF EXISTS "Allow all for authenticated users" ON public.plan_goals;
DROP POLICY IF EXISTS "Allow all for authenticated users" ON public.plan_tasks;
DROP POLICY IF EXISTS "Allow all for authenticated users" ON public.us_dates;
DROP POLICY IF EXISTS "Allow all for authenticated users" ON public.us_milestones;

DROP POLICY IF EXISTS "fun answers pair access" ON public.fun_answers;
CREATE POLICY "fun answers pair access"
  ON public.fun_answers
  FOR ALL
  TO authenticated
  USING ((select public.current_pair_id()) = pair_id)
  WITH CHECK (
    (select public.current_pair_id()) = pair_id
    AND (user_id IS NULL OR user_id = (select auth.uid()))
  );

DROP POLICY IF EXISTS "fun challenges pair access" ON public.fun_challenges;
CREATE POLICY "fun challenges pair access"
  ON public.fun_challenges
  FOR ALL
  TO authenticated
  USING ((select public.current_pair_id()) = pair_id)
  WITH CHECK (
    (select public.current_pair_id()) = pair_id
    AND (created_by IS NULL OR created_by = (select auth.uid()))
  );