-- Jiv chat upgrade: media, replies, edits/deletes, reactions and read receipts.
ALTER TABLE public.messages ADD COLUMN IF NOT EXISTS reply_to_id uuid REFERENCES public.messages(id) ON DELETE SET NULL;
ALTER TABLE public.messages ADD COLUMN IF NOT EXISTS media_path text;
ALTER TABLE public.messages ADD COLUMN IF NOT EXISTS media_type text;
ALTER TABLE public.messages ADD COLUMN IF NOT EXISTS media_name text;
ALTER TABLE public.messages ADD COLUMN IF NOT EXISTS edited_at timestamptz;
ALTER TABLE public.messages ADD COLUMN IF NOT EXISTS deleted_at timestamptz;

CREATE TABLE IF NOT EXISTS public.message_reactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id uuid NOT NULL REFERENCES public.messages(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  emoji text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (message_id, user_id, emoji)
);

CREATE TABLE IF NOT EXISTS public.message_reads (
  message_id uuid NOT NULL REFERENCES public.messages(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  read_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (message_id, user_id)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.messages TO authenticated;
GRANT SELECT, INSERT, DELETE ON public.message_reactions TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.message_reads TO authenticated;

ALTER TABLE public.message_reactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.message_reads ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "read pair reactions" ON public.message_reactions;
CREATE POLICY "read pair reactions" ON public.message_reactions FOR SELECT TO authenticated
USING (EXISTS (SELECT 1 FROM public.messages m WHERE m.id = message_id AND m.pair_id = public.current_pair_id()));
DROP POLICY IF EXISTS "write own reactions" ON public.message_reactions;
CREATE POLICY "write own reactions" ON public.message_reactions FOR INSERT TO authenticated
WITH CHECK (user_id = auth.uid() AND EXISTS (SELECT 1 FROM public.messages m WHERE m.id = message_id AND m.pair_id = public.current_pair_id()));
DROP POLICY IF EXISTS "delete own reactions" ON public.message_reactions;
CREATE POLICY "delete own reactions" ON public.message_reactions FOR DELETE TO authenticated
USING (user_id = auth.uid());

DROP POLICY IF EXISTS "read pair receipts" ON public.message_reads;
CREATE POLICY "read pair receipts" ON public.message_reads FOR SELECT TO authenticated
USING (EXISTS (SELECT 1 FROM public.messages m WHERE m.id = message_id AND m.pair_id = public.current_pair_id()));
DROP POLICY IF EXISTS "write own receipts" ON public.message_reads;
CREATE POLICY "write own receipts" ON public.message_reads FOR INSERT TO authenticated
WITH CHECK (user_id = auth.uid() AND EXISTS (SELECT 1 FROM public.messages m WHERE m.id = message_id AND m.pair_id = public.current_pair_id()));
DROP POLICY IF EXISTS "update own receipts" ON public.message_reads;
CREATE POLICY "update own receipts" ON public.message_reads FOR UPDATE TO authenticated
USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "edit own messages" ON public.messages;
CREATE POLICY "edit own messages" ON public.messages FOR UPDATE TO authenticated
USING (sender_id = auth.uid() AND pair_id = public.current_pair_id())
WITH CHECK (sender_id = auth.uid() AND pair_id = public.current_pair_id());
DROP POLICY IF EXISTS "delete own messages" ON public.messages;
CREATE POLICY "delete own messages" ON public.messages FOR DELETE TO authenticated
USING (sender_id = auth.uid() AND pair_id = public.current_pair_id());

CREATE INDEX IF NOT EXISTS message_reactions_message_idx ON public.message_reactions (message_id);
CREATE INDEX IF NOT EXISTS message_reads_message_idx ON public.message_reads (message_id);
ALTER TABLE public.message_reactions REPLICA IDENTITY FULL;
ALTER TABLE public.message_reads REPLICA IDENTITY FULL;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname='supabase_realtime' AND schemaname='public' AND tablename='message_reactions') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.message_reactions;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname='supabase_realtime' AND schemaname='public' AND tablename='message_reads') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.message_reads;
  END IF;
END $$;

INSERT INTO storage.buckets (id, name, public)
VALUES ('chat-media', 'chat-media', false)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "chat media pair read" ON storage.objects;
CREATE POLICY "chat media pair read" ON storage.objects FOR SELECT TO authenticated
USING (bucket_id = 'chat-media' AND (storage.foldername(name))[1] = public.current_pair_id()::text);
DROP POLICY IF EXISTS "chat media pair upload" ON storage.objects;
CREATE POLICY "chat media pair upload" ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'chat-media' AND (storage.foldername(name))[1] = public.current_pair_id()::text AND (storage.foldername(name))[2] = auth.uid()::text);
DROP POLICY IF EXISTS "chat media own delete" ON storage.objects;
CREATE POLICY "chat media own delete" ON storage.objects FOR DELETE TO authenticated
USING (bucket_id = 'chat-media' AND (storage.foldername(name))[1] = public.current_pair_id()::text AND (storage.foldername(name))[2] = auth.uid()::text);
