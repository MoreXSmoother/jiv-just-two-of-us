-- Keep scheduled love letters sealed from the recipient until their unlock time.
DROP POLICY IF EXISTS "love_letters_select_pair" ON public.love_letters;

CREATE POLICY "love_letters_select_pair"
  ON public.love_letters
  FOR SELECT
  TO authenticated
  USING (
    (SELECT public.current_pair_id()) = pair_id
    AND (
      author_id = (SELECT auth.uid())
      OR sender_id = (SELECT auth.uid())
      OR deliver_at IS NULL
      OR deliver_at <= now()
    )
  );
