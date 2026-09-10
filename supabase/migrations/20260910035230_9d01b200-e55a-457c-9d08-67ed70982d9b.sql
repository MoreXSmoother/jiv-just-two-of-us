ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS gender text;
ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_gender_check;
ALTER TABLE public.profiles ADD CONSTRAINT profiles_gender_check CHECK (gender IS NULL OR gender IN ('female','male'));

ALTER TABLE public.cycle_settings ADD COLUMN IF NOT EXISTS checkin_snoozed_on date;
ALTER TABLE public.cycle_settings ADD COLUMN IF NOT EXISTS checkin_answered_on date;
ALTER TABLE public.cycle_settings ADD COLUMN IF NOT EXISTS estimate_delayed_from date;