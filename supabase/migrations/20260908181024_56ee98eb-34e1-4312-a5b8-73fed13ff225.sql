
CREATE OR REPLACE FUNCTION public.ensure_date_reminders()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE _pair uuid; _me uuid; r record; _next date;
BEGIN
  _me := auth.uid();
  IF _me IS NULL THEN RETURN; END IF;
  _pair := public.current_pair_id();
  IF _pair IS NULL THEN RETURN; END IF;

  FOR r IN SELECT id, title, on_date, kind, recurring FROM public.us_dates WHERE pair_id = _pair LOOP
    IF r.recurring THEN
      _next := make_date(extract(year from current_date)::int, extract(month from r.on_date)::int, extract(day from r.on_date)::int);
      IF _next < current_date THEN
        _next := _next + interval '1 year';
      END IF;
    ELSE
      _next := r.on_date;
    END IF;

    IF _next >= current_date AND _next <= current_date + 7 THEN
      INSERT INTO public.notifications (pair_id, recipient_id, actor_id, kind, title, body, link, source_id)
      VALUES (_pair, _me, NULL, 'date_reminder_' || to_char(_next, 'YYYY'), 'Coming up soon',
              r.title || ' — ' || to_char(_next, 'Mon DD'), '/us', r.id)
      ON CONFLICT DO NOTHING;
    END IF;
  END LOOP;
END;
$$;

REVOKE ALL ON FUNCTION public.ensure_date_reminders() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ensure_date_reminders() TO authenticated;
