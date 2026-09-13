BEGIN;

REVOKE INSERT ON public.pairs FROM authenticated;

CREATE OR REPLACE FUNCTION public.create_pair(_together_since date DEFAULT NULL)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE _pair uuid;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(auth.uid()::text, 0));
  IF EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND pair_id IS NOT NULL) THEN
    RAISE EXCEPTION 'You are already in a space.';
  END IF;
  INSERT INTO public.pairs (together_since) VALUES (_together_since) RETURNING id INTO _pair;
  PERFORM set_config('jiv.allow_pair_change', 'on', true);
  UPDATE public.profiles SET pair_id = _pair WHERE id = auth.uid();
  PERFORM set_config('jiv.allow_pair_change', 'off', true);
  RETURN _pair;
END;
$$;

REVOKE ALL ON FUNCTION public.create_pair(date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_pair(date) TO authenticated;

CREATE OR REPLACE FUNCTION public.join_pair_by_code(_code text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE _pair uuid; _count int;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(auth.uid()::text, 0));
  IF EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND pair_id IS NOT NULL) THEN
    RAISE EXCEPTION 'You are already in a space.';
  END IF;
  SELECT id INTO _pair FROM public.pairs WHERE invite_code = upper(trim(_code));
  IF _pair IS NULL THEN RAISE EXCEPTION 'That invite code does not match any space.'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(_pair::text, 0));
  SELECT count(*) INTO _count FROM public.profiles WHERE pair_id = _pair;
  IF _count >= 2 THEN RAISE EXCEPTION 'This space already has two people in it.'; END IF;
  PERFORM set_config('jiv.allow_pair_change', 'on', true);
  UPDATE public.profiles SET pair_id = _pair WHERE id = auth.uid();
  PERFORM set_config('jiv.allow_pair_change', 'off', true);
  RETURN _pair;
END;
$$;

REVOKE ALL ON FUNCTION public.join_pair_by_code(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.join_pair_by_code(text) TO authenticated;

-- Block direct reassignment of a profile to an arbitrary pair.
CREATE OR REPLACE FUNCTION public.enforce_pair_capacity()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.pair_id IS NOT DISTINCT FROM OLD.pair_id THEN
    RETURN NEW;
  END IF;

  IF NEW.pair_id IS NULL THEN
    RETURN NEW;
  END IF;

  IF current_setting('jiv.allow_pair_change', true) IS DISTINCT FROM 'on' THEN
    RAISE EXCEPTION 'Pair membership can only be changed through the pairing flow.';
  END IF;

  IF (SELECT count(*) FROM public.profiles WHERE pair_id = NEW.pair_id) >= 2 THEN
    RAISE EXCEPTION 'This space already has two people in it.';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_profiles_pair_capacity ON public.profiles;
CREATE TRIGGER trg_profiles_pair_capacity
BEFORE UPDATE OF pair_id ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.enforce_pair_capacity();

REVOKE ALL ON FUNCTION public.enforce_pair_capacity() FROM PUBLIC, anon, authenticated;

-- Prevent authenticated users from moving their mood row into another pair.
DROP POLICY IF EXISTS "update own moods" ON public.moods;
CREATE POLICY "update own moods" ON public.moods
FOR UPDATE TO authenticated
USING (user_id = auth.uid() AND pair_id = public.current_pair_id())
WITH CHECK (user_id = auth.uid() AND pair_id = public.current_pair_id());

-- Keep authorship immutable on shared planning records while allowing either partner
-- to edit the shared content itself.
CREATE OR REPLACE FUNCTION public.prevent_created_by_change()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.created_by IS DISTINCT FROM OLD.created_by THEN
    RAISE EXCEPTION 'Creator cannot be changed.';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_plan_events_created_by ON public.plan_events;
CREATE TRIGGER trg_plan_events_created_by
BEFORE UPDATE ON public.plan_events
FOR EACH ROW EXECUTE FUNCTION public.prevent_created_by_change();

DROP TRIGGER IF EXISTS trg_plan_goals_created_by ON public.plan_goals;
CREATE TRIGGER trg_plan_goals_created_by
BEFORE UPDATE ON public.plan_goals
FOR EACH ROW EXECUTE FUNCTION public.prevent_created_by_change();

DROP TRIGGER IF EXISTS trg_plan_tasks_created_by ON public.plan_tasks;
CREATE TRIGGER trg_plan_tasks_created_by
BEFORE UPDATE ON public.plan_tasks
FOR EACH ROW EXECUTE FUNCTION public.prevent_created_by_change();

DROP TRIGGER IF EXISTS trg_us_dates_created_by ON public.us_dates;
CREATE TRIGGER trg_us_dates_created_by
BEFORE UPDATE ON public.us_dates
FOR EACH ROW EXECUTE FUNCTION public.prevent_created_by_change();

REVOKE ALL ON FUNCTION public.prevent_created_by_change() FROM PUBLIC, anon, authenticated;

COMMIT;
