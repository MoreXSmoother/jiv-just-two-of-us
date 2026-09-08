CREATE TABLE public.daily_answers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pair_id uuid NOT NULL REFERENCES public.pairs(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  day date NOT NULL DEFAULT ((now() AT TIME ZONE 'utc')::date),
  prompt_id text NOT NULL,
  answer text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (pair_id, user_id, day)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.daily_answers TO authenticated;
GRANT ALL ON public.daily_answers TO service_role;

ALTER TABLE public.daily_answers ENABLE ROW LEVEL SECURITY;

CREATE POLICY "read own daily answer" ON public.daily_answers
  FOR SELECT TO authenticated
  USING (pair_id = public.current_pair_id() AND user_id = auth.uid());

CREATE POLICY "read partner daily answer after answering" ON public.daily_answers
  FOR SELECT TO authenticated
  USING (
    pair_id = public.current_pair_id()
    AND user_id <> auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.daily_answers mine
      WHERE mine.pair_id = daily_answers.pair_id
        AND mine.user_id = auth.uid()
        AND mine.day = daily_answers.day
    )
  );

CREATE POLICY "write own daily answer" ON public.daily_answers
  FOR INSERT TO authenticated
  WITH CHECK (pair_id = public.current_pair_id() AND user_id = auth.uid());

CREATE POLICY "update own daily answer" ON public.daily_answers
  FOR UPDATE TO authenticated
  USING (pair_id = public.current_pair_id() AND user_id = auth.uid())
  WITH CHECK (pair_id = public.current_pair_id() AND user_id = auth.uid());

CREATE TRIGGER trg_daily_answers_touch BEFORE UPDATE ON public.daily_answers
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE INDEX idx_daily_answers_pair_day ON public.daily_answers (pair_id, day);

CREATE TABLE public.love_letters (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pair_id uuid NOT NULL REFERENCES public.pairs(id) ON DELETE CASCADE,
  author_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL,
  body text NOT NULL,
  status text NOT NULL DEFAULT 'sent' CHECK (status IN ('draft','sent')),
  deliver_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.love_letters TO authenticated;
GRANT ALL ON public.love_letters TO service_role;

ALTER TABLE public.love_letters ENABLE ROW LEVEL SECURITY;

CREATE POLICY "author reads own letters" ON public.love_letters
  FOR SELECT TO authenticated
  USING (pair_id = public.current_pair_id() AND author_id = auth.uid());

CREATE POLICY "partner reads delivered letters" ON public.love_letters
  FOR SELECT TO authenticated
  USING (
    pair_id = public.current_pair_id()
    AND author_id <> auth.uid()
    AND status = 'sent'
    AND (deliver_at IS NULL OR deliver_at <= now())
  );

CREATE POLICY "author writes letters" ON public.love_letters
  FOR INSERT TO authenticated
  WITH CHECK (pair_id = public.current_pair_id() AND author_id = auth.uid());

CREATE POLICY "author edits undelivered letters" ON public.love_letters
  FOR UPDATE TO authenticated
  USING (
    pair_id = public.current_pair_id() AND author_id = auth.uid()
    AND (status = 'draft' OR (deliver_at IS NOT NULL AND deliver_at > now()))
  )
  WITH CHECK (pair_id = public.current_pair_id() AND author_id = auth.uid());

CREATE POLICY "author deletes undelivered letters" ON public.love_letters
  FOR DELETE TO authenticated
  USING (
    pair_id = public.current_pair_id() AND author_id = auth.uid()
    AND (status = 'draft' OR (deliver_at IS NOT NULL AND deliver_at > now()))
  );

CREATE TRIGGER trg_love_letters_touch BEFORE UPDATE ON public.love_letters
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE INDEX idx_love_letters_pair ON public.love_letters (pair_id, created_at DESC);

CREATE OR REPLACE FUNCTION public.notify_on_letter()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  IF NEW.status = 'sent' AND (NEW.deliver_at IS NULL OR NEW.deliver_at <= now()) THEN
    PERFORM public.notify_partner(NEW.pair_id, NEW.author_id, 'letter', 'A letter for you',
      NEW.title, '/daily', NEW.id);
  END IF;
  RETURN NEW;
END; $$;

CREATE TRIGGER trg_notify_letter AFTER INSERT ON public.love_letters
  FOR EACH ROW EXECUTE FUNCTION public.notify_on_letter();

CREATE OR REPLACE FUNCTION public.deliver_due_letters()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE _pair uuid; r record;
BEGIN
  IF auth.uid() IS NULL THEN RETURN; END IF;
  _pair := public.current_pair_id();
  IF _pair IS NULL THEN RETURN; END IF;

  FOR r IN
    SELECT id, author_id, title FROM public.love_letters
     WHERE pair_id = _pair AND status = 'sent'
       AND deliver_at IS NOT NULL AND deliver_at <= now()
  LOOP
    PERFORM public.notify_partner(_pair, r.author_id, 'letter', 'A letter for you', r.title, '/daily', r.id);
  END LOOP;
END; $$;

REVOKE EXECUTE ON FUNCTION public.notify_on_letter() FROM public, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.deliver_due_letters() FROM public, anon;

ALTER PUBLICATION supabase_realtime ADD TABLE public.daily_answers;
ALTER PUBLICATION supabase_realtime ADD TABLE public.love_letters;
ALTER TABLE public.daily_answers REPLICA IDENTITY FULL;
ALTER TABLE public.love_letters REPLICA IDENTITY FULL;