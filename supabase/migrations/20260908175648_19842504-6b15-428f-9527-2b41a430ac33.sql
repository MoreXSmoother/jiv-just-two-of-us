
CREATE TABLE public.us_dates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pair_id uuid NOT NULL REFERENCES public.pairs(id) ON DELETE CASCADE,
  created_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL,
  on_date date NOT NULL,
  kind text NOT NULL DEFAULT 'date',
  recurring boolean NOT NULL DEFAULT true,
  note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT us_dates_kind_check CHECK (kind IN ('date','birthday','milestone'))
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.us_dates TO authenticated;
GRANT ALL ON public.us_dates TO service_role;
ALTER TABLE public.us_dates ENABLE ROW LEVEL SECURITY;
CREATE POLICY "couple read us dates" ON public.us_dates FOR SELECT TO authenticated USING (pair_id = current_pair_id());
CREATE POLICY "couple insert us dates" ON public.us_dates FOR INSERT TO authenticated WITH CHECK (pair_id = current_pair_id() AND created_by = auth.uid());
CREATE POLICY "couple update us dates" ON public.us_dates FOR UPDATE TO authenticated USING (pair_id = current_pair_id()) WITH CHECK (pair_id = current_pair_id());
CREATE POLICY "couple delete us dates" ON public.us_dates FOR DELETE TO authenticated USING (pair_id = current_pair_id());

CREATE INDEX us_dates_pair_idx ON public.us_dates (pair_id, on_date);
CREATE TRIGGER trg_us_dates_touch BEFORE UPDATE ON public.us_dates FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
ALTER TABLE public.us_dates REPLICA IDENTITY FULL;
ALTER PUBLICATION supabase_realtime ADD TABLE public.us_dates;
