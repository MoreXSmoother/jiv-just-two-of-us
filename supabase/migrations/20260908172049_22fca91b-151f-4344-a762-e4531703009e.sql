
CREATE TABLE public.plan_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pair_id uuid NOT NULL REFERENCES public.pairs(id) ON DELETE CASCADE,
  created_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL,
  event_date date NOT NULL,
  event_time time,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.plan_events TO authenticated;
GRANT ALL ON public.plan_events TO service_role;
ALTER TABLE public.plan_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY "couple read events" ON public.plan_events FOR SELECT TO authenticated USING (pair_id = current_pair_id());
CREATE POLICY "couple insert events" ON public.plan_events FOR INSERT TO authenticated WITH CHECK (pair_id = current_pair_id() AND created_by = auth.uid());
CREATE POLICY "couple update events" ON public.plan_events FOR UPDATE TO authenticated USING (pair_id = current_pair_id()) WITH CHECK (pair_id = current_pair_id());
CREATE POLICY "couple delete events" ON public.plan_events FOR DELETE TO authenticated USING (pair_id = current_pair_id());

CREATE TABLE public.plan_goals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pair_id uuid NOT NULL REFERENCES public.pairs(id) ON DELETE CASCADE,
  created_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL,
  description text,
  completed_at timestamptz,
  completed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.plan_goals TO authenticated;
GRANT ALL ON public.plan_goals TO service_role;
ALTER TABLE public.plan_goals ENABLE ROW LEVEL SECURITY;
CREATE POLICY "couple read goals" ON public.plan_goals FOR SELECT TO authenticated USING (pair_id = current_pair_id());
CREATE POLICY "couple insert goals" ON public.plan_goals FOR INSERT TO authenticated WITH CHECK (pair_id = current_pair_id() AND created_by = auth.uid());
CREATE POLICY "couple update goals" ON public.plan_goals FOR UPDATE TO authenticated USING (pair_id = current_pair_id()) WITH CHECK (pair_id = current_pair_id());
CREATE POLICY "couple delete goals" ON public.plan_goals FOR DELETE TO authenticated USING (pair_id = current_pair_id());

CREATE TABLE public.plan_tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pair_id uuid NOT NULL REFERENCES public.pairs(id) ON DELETE CASCADE,
  created_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL,
  completed_at timestamptz,
  completed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.plan_tasks TO authenticated;
GRANT ALL ON public.plan_tasks TO service_role;
ALTER TABLE public.plan_tasks ENABLE ROW LEVEL SECURITY;
CREATE POLICY "couple read tasks" ON public.plan_tasks FOR SELECT TO authenticated USING (pair_id = current_pair_id());
CREATE POLICY "couple insert tasks" ON public.plan_tasks FOR INSERT TO authenticated WITH CHECK (pair_id = current_pair_id() AND created_by = auth.uid());
CREATE POLICY "couple update tasks" ON public.plan_tasks FOR UPDATE TO authenticated USING (pair_id = current_pair_id()) WITH CHECK (pair_id = current_pair_id());
CREATE POLICY "couple delete tasks" ON public.plan_tasks FOR DELETE TO authenticated USING (pair_id = current_pair_id());

CREATE INDEX plan_events_pair_date_idx ON public.plan_events (pair_id, event_date);
CREATE INDEX plan_goals_pair_idx ON public.plan_goals (pair_id, created_at DESC);
CREATE INDEX plan_tasks_pair_idx ON public.plan_tasks (pair_id, created_at DESC);

CREATE TRIGGER trg_plan_events_touch BEFORE UPDATE ON public.plan_events FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
CREATE TRIGGER trg_plan_goals_touch BEFORE UPDATE ON public.plan_goals FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
CREATE TRIGGER trg_plan_tasks_touch BEFORE UPDATE ON public.plan_tasks FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

ALTER TABLE public.plan_events REPLICA IDENTITY FULL;
ALTER TABLE public.plan_goals REPLICA IDENTITY FULL;
ALTER TABLE public.plan_tasks REPLICA IDENTITY FULL;
ALTER PUBLICATION supabase_realtime ADD TABLE public.plan_events;
ALTER PUBLICATION supabase_realtime ADD TABLE public.plan_goals;
ALTER PUBLICATION supabase_realtime ADD TABLE public.plan_tasks;
