BEGIN;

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
  RETURN _pair;
END;
$$;

COMMIT;

-- This migration is mirrored in production under the same logical change.

-- End of migration.








