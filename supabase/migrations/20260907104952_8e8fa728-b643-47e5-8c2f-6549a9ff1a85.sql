CREATE OR REPLACE FUNCTION public.create_pair(_together_since date DEFAULT NULL)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _pair uuid;
BEGIN
  INSERT INTO public.pairs (together_since) VALUES (_together_since) RETURNING id INTO _pair;
  UPDATE public.profiles SET pair_id = _pair WHERE id = auth.uid();
  RETURN _pair;
END;
$$;
REVOKE ALL ON FUNCTION public.create_pair(date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_pair(date) TO authenticated;