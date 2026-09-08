ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS birthday date,
  ADD COLUMN IF NOT EXISTS notify_enabled boolean NOT NULL DEFAULT true;

CREATE OR REPLACE FUNCTION public.notify_partner(_pair_id uuid, _actor_id uuid, _kind text, _title text, _body text, _link text, _source_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE _partner uuid; _enabled boolean;
BEGIN
  SELECT id, notify_enabled INTO _partner, _enabled FROM public.profiles
   WHERE pair_id = _pair_id AND id IS DISTINCT FROM _actor_id
   LIMIT 1;
  IF _partner IS NULL OR _enabled IS NOT TRUE THEN RETURN; END IF;
  INSERT INTO public.notifications (pair_id, recipient_id, actor_id, kind, title, body, link, source_id)
  VALUES (_pair_id, _partner, _actor_id, _kind, _title, _body, _link, _source_id)
  ON CONFLICT DO NOTHING;
END;
$function$;
