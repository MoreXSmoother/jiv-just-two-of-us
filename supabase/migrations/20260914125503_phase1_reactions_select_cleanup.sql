-- Keep a single authoritative, expiry-aware reaction SELECT policy.
DROP POLICY IF EXISTS "message_reactions_select_pair" ON public.message_reactions;
DROP POLICY IF EXISTS "read pair reactions" ON public.message_reactions;
CREATE POLICY "read pair reactions" ON public.message_reactions
FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.messages m
    WHERE m.id = message_reactions.message_id
      AND m.pair_id = public.current_pair_id()
      AND (m.expires_at IS NULL OR m.expires_at > now())
  )
);
