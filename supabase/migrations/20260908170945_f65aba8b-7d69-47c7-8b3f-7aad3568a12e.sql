CREATE TABLE public.fun_answers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pair_id uuid NOT NULL REFERENCES public.pairs(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  activity text NOT NULL CHECK (activity IN ('quiz','wyr')),
  prompt_id text NOT NULL,
  choice text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (pair_id, user_id, activity, prompt_id)
);
CREATE INDEX fun_answers_pair_idx ON public.fun_answers(pair_id, activity);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.fun_answers TO authenticated;
GRANT ALL ON public.fun_answers TO service_role;
ALTER TABLE public.fun_answers ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Couple can read fun answers" ON public.fun_answers FOR SELECT TO authenticated USING (pair_id = public.current_pair_id());
CREATE POLICY "Own answer insert" ON public.fun_answers FOR INSERT TO authenticated WITH CHECK (pair_id = public.current_pair_id() AND user_id = auth.uid());
CREATE POLICY "Own answer update" ON public.fun_answers FOR UPDATE TO authenticated USING (pair_id = public.current_pair_id() AND user_id = auth.uid()) WITH CHECK (pair_id = public.current_pair_id() AND user_id = auth.uid());
CREATE POLICY "Own answer delete" ON public.fun_answers FOR DELETE TO authenticated USING (pair_id = public.current_pair_id() AND user_id = auth.uid());

CREATE TABLE public.fun_challenges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pair_id uuid NOT NULL REFERENCES public.pairs(id) ON DELETE CASCADE,
  day date NOT NULL,
  prompt_id text NOT NULL,
  completed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (pair_id, day)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.fun_challenges TO authenticated;
GRANT ALL ON public.fun_challenges TO service_role;
ALTER TABLE public.fun_challenges ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Couple can read challenges" ON public.fun_challenges FOR SELECT TO authenticated USING (pair_id = public.current_pair_id());
CREATE POLICY "Couple can insert challenges" ON public.fun_challenges FOR INSERT TO authenticated WITH CHECK (pair_id = public.current_pair_id());
CREATE POLICY "Couple can update challenges" ON public.fun_challenges FOR UPDATE TO authenticated USING (pair_id = public.current_pair_id()) WITH CHECK (pair_id = public.current_pair_id());

CREATE TRIGGER trg_fun_answers_touch BEFORE UPDATE ON public.fun_answers FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
CREATE TRIGGER trg_fun_challenges_touch BEFORE UPDATE ON public.fun_challenges FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

ALTER TABLE public.fun_answers REPLICA IDENTITY FULL;
ALTER TABLE public.fun_challenges REPLICA IDENTITY FULL;
ALTER PUBLICATION supabase_realtime ADD TABLE public.fun_answers;
ALTER PUBLICATION supabase_realtime ADD TABLE public.fun_challenges;