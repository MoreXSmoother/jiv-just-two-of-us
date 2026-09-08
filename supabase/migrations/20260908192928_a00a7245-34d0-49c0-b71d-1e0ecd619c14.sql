
CREATE TABLE public.cycle_settings (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  cycle_length int NOT NULL DEFAULT 28,
  period_length int NOT NULL DEFAULT 5,
  share_with_partner boolean NOT NULL DEFAULT false,
  reminder_enabled boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.cycle_settings TO authenticated;
GRANT ALL ON public.cycle_settings TO service_role;
ALTER TABLE public.cycle_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own cycle settings" ON public.cycle_settings FOR ALL TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE TRIGGER trg_cycle_settings_touch BEFORE UPDATE ON public.cycle_settings
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE TABLE public.cycle_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  start_date date NOT NULL,
  end_date date,
  symptoms text[] NOT NULL DEFAULT '{}',
  note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, start_date)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.cycle_entries TO authenticated;
GRANT ALL ON public.cycle_entries TO service_role;
ALTER TABLE public.cycle_entries ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own cycle entries" ON public.cycle_entries FOR ALL TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE INDEX idx_cycle_entries_user_start ON public.cycle_entries (user_id, start_date DESC);
CREATE TRIGGER trg_cycle_entries_touch BEFORE UPDATE ON public.cycle_entries
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- Limited partner view: only when the partner explicitly shares.
CREATE OR REPLACE FUNCTION public.partner_cycle_summary()
RETURNS TABLE (
  partner_id uuid,
  cycle_length int,
  period_length int,
  last_start date,
  estimated_next date
)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE _pair uuid; _partner uuid;
BEGIN
  IF auth.uid() IS NULL THEN RETURN; END IF;
  _pair := public.current_pair_id();
  IF _pair IS NULL THEN RETURN; END IF;
  SELECT id INTO _partner FROM public.profiles
   WHERE pair_id = _pair AND id IS DISTINCT FROM auth.uid() LIMIT 1;
  IF _partner IS NULL THEN RETURN; END IF;

  RETURN QUERY
  SELECT s.user_id,
         s.cycle_length,
         s.period_length,
         e.start_date,
         (e.start_date + s.cycle_length)::date
  FROM public.cycle_settings s
  LEFT JOIN LATERAL (
    SELECT start_date FROM public.cycle_entries
     WHERE user_id = s.user_id ORDER BY start_date DESC LIMIT 1
  ) e ON true
  WHERE s.user_id = _partner AND s.share_with_partner = true;
END;
$$;

-- Gentle in-app reminder for the estimated upcoming period (own notification only).
CREATE OR REPLACE FUNCTION public.ensure_cycle_reminder()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE _me uuid; _pair uuid; _next date; _len int;
BEGIN
  _me := auth.uid();
  IF _me IS NULL THEN RETURN; END IF;
  _pair := public.current_pair_id();
  IF _pair IS NULL THEN RETURN; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.cycle_settings WHERE user_id = _me AND reminder_enabled) THEN RETURN; END IF;

  SELECT cycle_length INTO _len FROM public.cycle_settings WHERE user_id = _me;
  SELECT (start_date + _len)::date INTO _next FROM public.cycle_entries
   WHERE user_id = _me ORDER BY start_date DESC LIMIT 1;
  IF _next IS NULL THEN RETURN; END IF;

  IF _next >= current_date AND _next <= current_date + 3 THEN
    INSERT INTO public.notifications (pair_id, recipient_id, actor_id, kind, title, body, link, source_id)
    VALUES (_pair, _me, NULL, 'cycle_reminder_' || to_char(_next, 'YYYYMMDD'),
            'A gentle heads-up',
            'Your estimated next period is around ' || to_char(_next, 'Mon DD') || ' — an estimate only.',
            '/cycle', NULL)
    ON CONFLICT DO NOTHING;
  END IF;
END;
$$;
