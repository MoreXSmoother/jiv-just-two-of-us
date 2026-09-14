-- Rich chat payloads: structured location/contact/GIF messages.
ALTER TABLE public.messages
  ADD COLUMN IF NOT EXISTS message_kind text NOT NULL DEFAULT 'text',
  ADD COLUMN IF NOT EXISTS metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS expires_at timestamptz;

ALTER TABLE public.messages
  DROP CONSTRAINT IF EXISTS messages_kind_check;

ALTER TABLE public.messages
  ADD CONSTRAINT messages_kind_check
  CHECK (message_kind IN ('text','image','video','voice','gif','location','contact','file','system'));

CREATE INDEX IF NOT EXISTS messages_pair_kind_created_idx
  ON public.messages (pair_id, message_kind, created_at DESC);

CREATE INDEX IF NOT EXISTS messages_pair_expiry_idx
  ON public.messages (pair_id, expires_at)
  WHERE deleted_at IS NULL AND expires_at IS NOT NULL;

-- Expired messages should stop being readable even when the cleanup job has not run.
DROP POLICY IF EXISTS "read pair messages" ON public.messages;
CREATE POLICY "read pair messages" ON public.messages
  FOR SELECT TO authenticated
  USING (
    pair_id = public.current_pair_id()
    AND (expires_at IS NULL OR expires_at > now())
  );

-- Keep notification previews useful for rich messages.
CREATE OR REPLACE FUNCTION public.notify_on_message() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
  _title text;
  _body text;
BEGIN
  _title := CASE NEW.message_kind
    WHEN 'gif' THEN 'New GIF'
    WHEN 'voice' THEN 'New voice message'
    WHEN 'image' THEN 'New photo'
    WHEN 'video' THEN 'New video'
    WHEN 'location' THEN 'Shared a location'
    WHEN 'contact' THEN 'Shared a contact'
    ELSE 'New message'
  END;
  _body := NULLIF(left(NEW.body, 90), '');
  IF _body IS NULL THEN
    _body := CASE NEW.message_kind
      WHEN 'gif' THEN 'Your person sent a GIF'
      WHEN 'voice' THEN 'Your person sent a voice message'
      WHEN 'image' THEN 'Your person shared a photo'
      WHEN 'video' THEN 'Your person shared a video'
      WHEN 'location' THEN 'Your person shared a location'
      WHEN 'contact' THEN 'Your person shared a contact'
      ELSE 'Your person sent something new'
    END;
  END IF;
  PERFORM public.notify_partner(NEW.pair_id, NEW.sender_id, 'message', _title,
    _body, '/chat', NEW.id);
  RETURN NEW;
END; $$;

-- Realtime notification rows remain private to their recipient.
ALTER TABLE public.notifications REPLICA IDENTITY FULL;
