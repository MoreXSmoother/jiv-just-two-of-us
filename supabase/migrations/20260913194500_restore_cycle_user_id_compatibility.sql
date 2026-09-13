ALTER TABLE public.cycle_settings ADD COLUMN IF NOT EXISTS user_id uuid;

UPDATE public.cycle_settings
SET user_id = profile_id
WHERE user_id IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS cycle_settings_user_id_key
  ON public.cycle_settings (user_id);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'cycle_settings_user_id_fkey'
      AND conrelid = 'public.cycle_settings'::regclass
  ) THEN
    ALTER TABLE public.cycle_settings
      ADD CONSTRAINT cycle_settings_user_id_fkey
      FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.sync_cycle_settings_user_id()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.profile_id IS NULL THEN
    NEW.profile_id := NEW.user_id;
  END IF;
  IF NEW.user_id IS NULL THEN
    NEW.user_id := NEW.profile_id;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_cycle_settings_user_id_compat ON public.cycle_settings;
CREATE TRIGGER trg_cycle_settings_user_id_compat
BEFORE INSERT OR UPDATE OF user_id, profile_id
ON public.cycle_settings
FOR EACH ROW
EXECUTE FUNCTION public.sync_cycle_settings_user_id();
