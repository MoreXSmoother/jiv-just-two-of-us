
-- Guard: profiles.pair_id may only be set through the trusted join/create functions
CREATE OR REPLACE FUNCTION public.guard_profile_pair_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.pair_id IS DISTINCT FROM OLD.pair_id
     AND NEW.pair_id IS NOT NULL
     AND coalesce(current_setting('jiv.allow_pair_change', true), '') <> 'on' THEN
    RAISE EXCEPTION 'Joining a space is only possible with a valid invite code.';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS guard_profile_pair_change ON public.profiles;
CREATE TRIGGER guard_profile_pair_change
BEFORE UPDATE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.guard_profile_pair_change();

CREATE OR REPLACE FUNCTION public.create_pair(_together_since date DEFAULT NULL::date)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE _pair uuid;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not signed in.'; END IF;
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

CREATE OR REPLACE FUNCTION public.join_pair_by_code(_code text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE _pair uuid; _count int;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not signed in.'; END IF;
  IF EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND pair_id IS NOT NULL) THEN
    RAISE EXCEPTION 'You are already in a space.';
  END IF;
  SELECT id INTO _pair FROM public.pairs WHERE invite_code = upper(trim(_code));
  IF _pair IS NULL THEN RAISE EXCEPTION 'That invite code does not match any space.'; END IF;
  SELECT count(*) INTO _count FROM public.profiles WHERE pair_id = _pair;
  IF _count >= 2 THEN RAISE EXCEPTION 'This space already has two people in it.'; END IF;
  PERFORM set_config('jiv.allow_pair_change', 'on', true);
  UPDATE public.profiles SET pair_id = _pair WHERE id = auth.uid();
  PERFORM set_config('jiv.allow_pair_change', 'off', true);
  RETURN _pair;
END;
$$;

REVOKE ALL ON FUNCTION public.guard_profile_pair_change() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.create_pair(date) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.join_pair_by_code(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_pair(date) TO authenticated;
GRANT EXECUTE ON FUNCTION public.join_pair_by_code(text) TO authenticated;

-- Spaces may only be created through create_pair()
DROP POLICY IF EXISTS "create pair" ON public.pairs;
