-- PAIRS
CREATE TABLE public.pairs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  together_since date,
  next_date_at timestamptz,
  next_date_title text,
  next_date_note text,
  invite_code text NOT NULL UNIQUE DEFAULT upper(substr(replace(gen_random_uuid()::text,'-',''),1,8)),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name text NOT NULL DEFAULT 'You',
  avatar_url text,
  pair_id uuid REFERENCES public.pairs(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_profiles_pair ON public.profiles(pair_id);

CREATE OR REPLACE FUNCTION public.current_pair_id()
RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT pair_id FROM public.profiles WHERE id = auth.uid()
$$;

CREATE TABLE public.notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pair_id uuid NOT NULL REFERENCES public.pairs(id) ON DELETE CASCADE,
  author_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_notes_pair ON public.notes(pair_id, created_at DESC);

CREATE TABLE public.moods (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pair_id uuid NOT NULL REFERENCES public.pairs(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  day date NOT NULL DEFAULT (now() AT TIME ZONE 'utc')::date,
  mood text NOT NULL,
  note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, day)
);
CREATE INDEX idx_moods_pair_day ON public.moods(pair_id, day DESC);

CREATE TABLE public.memories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pair_id uuid NOT NULL REFERENCES public.pairs(id) ON DELETE CASCADE,
  author_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL,
  caption text,
  photo_path text,
  happened_on date NOT NULL DEFAULT (now() AT TIME ZONE 'utc')::date,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_memories_pair ON public.memories(pair_id, happened_on DESC);

-- GRANTS
GRANT SELECT, INSERT, UPDATE, DELETE ON public.pairs TO authenticated;
GRANT ALL ON public.pairs TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.notes TO authenticated;
GRANT ALL ON public.notes TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.moods TO authenticated;
GRANT ALL ON public.moods TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.memories TO authenticated;
GRANT ALL ON public.memories TO service_role;
GRANT EXECUTE ON FUNCTION public.current_pair_id() TO authenticated;

ALTER TABLE public.pairs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.moods ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.memories ENABLE ROW LEVEL SECURITY;

-- PROFILES policies
CREATE POLICY "read own or partner profile" ON public.profiles FOR SELECT TO authenticated
  USING (id = auth.uid() OR (pair_id IS NOT NULL AND pair_id = public.current_pair_id()));
CREATE POLICY "insert own profile" ON public.profiles FOR INSERT TO authenticated
  WITH CHECK (id = auth.uid());
CREATE POLICY "update own profile" ON public.profiles FOR UPDATE TO authenticated
  USING (id = auth.uid()) WITH CHECK (id = auth.uid());

-- PAIRS policies
CREATE POLICY "read own pair" ON public.pairs FOR SELECT TO authenticated
  USING (id = public.current_pair_id());
CREATE POLICY "create pair" ON public.pairs FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "update own pair" ON public.pairs FOR UPDATE TO authenticated
  USING (id = public.current_pair_id()) WITH CHECK (id = public.current_pair_id());

-- NOTES policies
CREATE POLICY "read pair notes" ON public.notes FOR SELECT TO authenticated
  USING (pair_id = public.current_pair_id());
CREATE POLICY "write own notes" ON public.notes FOR INSERT TO authenticated
  WITH CHECK (pair_id = public.current_pair_id() AND author_id = auth.uid());
CREATE POLICY "delete own notes" ON public.notes FOR DELETE TO authenticated
  USING (author_id = auth.uid());

-- MOODS policies
CREATE POLICY "read pair moods" ON public.moods FOR SELECT TO authenticated
  USING (pair_id = public.current_pair_id());
CREATE POLICY "write own moods" ON public.moods FOR INSERT TO authenticated
  WITH CHECK (pair_id = public.current_pair_id() AND user_id = auth.uid());
CREATE POLICY "update own moods" ON public.moods FOR UPDATE TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

-- MEMORIES policies
CREATE POLICY "read pair memories" ON public.memories FOR SELECT TO authenticated
  USING (pair_id = public.current_pair_id());
CREATE POLICY "write own memories" ON public.memories FOR INSERT TO authenticated
  WITH CHECK (pair_id = public.current_pair_id() AND author_id = auth.uid());
CREATE POLICY "update own memories" ON public.memories FOR UPDATE TO authenticated
  USING (author_id = auth.uid()) WITH CHECK (author_id = auth.uid());
CREATE POLICY "delete own memories" ON public.memories FOR DELETE TO authenticated
  USING (author_id = auth.uid());

-- Enforce max two people per pair
CREATE OR REPLACE FUNCTION public.enforce_pair_capacity()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.pair_id IS NOT NULL AND (OLD.pair_id IS DISTINCT FROM NEW.pair_id) THEN
    IF (SELECT count(*) FROM public.profiles WHERE pair_id = NEW.pair_id) >= 2 THEN
      RAISE EXCEPTION 'This space already has two people in it.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER trg_pair_capacity BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.enforce_pair_capacity();

-- updated_at
CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END; $$;
CREATE TRIGGER trg_pairs_touch BEFORE UPDATE ON public.pairs FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
CREATE TRIGGER trg_profiles_touch BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
CREATE TRIGGER trg_moods_touch BEFORE UPDATE ON public.moods FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- Auto-create a profile on signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.profiles (id, display_name, avatar_url)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'display_name', NEW.raw_user_meta_data->>'full_name', split_part(NEW.email,'@',1), 'You'),
    NEW.raw_user_meta_data->>'avatar_url'
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Join a pair by invite code (security definer so the joiner can find the pair)
CREATE OR REPLACE FUNCTION public.join_pair_by_code(_code text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _pair uuid; _count int;
BEGIN
  SELECT id INTO _pair FROM public.pairs WHERE invite_code = upper(trim(_code));
  IF _pair IS NULL THEN RAISE EXCEPTION 'That invite code does not match any space.'; END IF;
  SELECT count(*) INTO _count FROM public.profiles WHERE pair_id = _pair;
  IF _count >= 2 THEN RAISE EXCEPTION 'This space already has two people in it.'; END IF;
  UPDATE public.profiles SET pair_id = _pair WHERE id = auth.uid();
  RETURN _pair;
END;
$$;
GRANT EXECUTE ON FUNCTION public.join_pair_by_code(text) TO authenticated;

-- Storage policies for the private 'memories' bucket (bucket created separately)
CREATE POLICY "pair can read memory photos" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'memories' AND (storage.foldername(name))[1] = public.current_pair_id()::text);
CREATE POLICY "pair can upload memory photos" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'memories' AND (storage.foldername(name))[1] = public.current_pair_id()::text);
CREATE POLICY "pair can delete memory photos" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'memories' AND (storage.foldername(name))[1] = public.current_pair_id()::text);