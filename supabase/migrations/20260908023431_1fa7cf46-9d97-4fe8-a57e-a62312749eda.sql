CREATE TABLE public.messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pair_id uuid NOT NULL REFERENCES public.pairs(id) ON DELETE CASCADE,
  sender_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT ON public.messages TO authenticated;
GRANT ALL ON public.messages TO service_role;

ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "read pair messages" ON public.messages
  FOR SELECT TO authenticated
  USING (pair_id = public.current_pair_id());

CREATE POLICY "write own messages" ON public.messages
  FOR INSERT TO authenticated
  WITH CHECK (pair_id = public.current_pair_id() AND sender_id = auth.uid());

CREATE INDEX messages_pair_created_idx ON public.messages (pair_id, created_at);

ALTER TABLE public.messages REPLICA IDENTITY FULL;
ALTER PUBLICATION supabase_realtime ADD TABLE public.messages;