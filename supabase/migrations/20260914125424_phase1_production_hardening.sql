-- Phase 1 production hardening: remove redundant permissive chat access,
-- cache auth-context expressions for RLS, and lock trigger-only functions.

-- Trigger functions are invoked by PostgreSQL; clients never need EXECUTE.
REVOKE ALL ON FUNCTION public.broadcast_chat_message() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.broadcast_chat_reaction() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.notify_on_message() FROM PUBLIC, anon, authenticated;

-- RLS helper is intentionally callable only by authenticated clients/policies.
REVOKE ALL ON FUNCTION public.user_in_pair(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.user_in_pair(uuid) TO authenticated;

-- Partner-only API: no anonymous execution.
REVOKE ALL ON FUNCTION public.partner_cycle_summary() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.partner_cycle_summary() TO authenticated;

-- Avoid a second permissive SELECT policy on messages. The remaining policy
-- enforces both pair membership and message expiry.
DROP POLICY IF EXISTS "messages_select_pair" ON public.messages;

-- RLS init-plan hardening: evaluate stable auth context once per statement.
ALTER POLICY "manage own cycle settings" ON public.cycle_settings
  USING (profile_id = (SELECT auth.uid()))
  WITH CHECK (profile_id = (SELECT auth.uid()));

ALTER POLICY "delete own memories" ON public.memories
  USING (author_id = (SELECT auth.uid()));
ALTER POLICY "read pair memories" ON public.memories
  USING (pair_id = (SELECT public.current_pair_id()));
ALTER POLICY "update own memories" ON public.memories
  USING (author_id = (SELECT auth.uid()))
  WITH CHECK (author_id = (SELECT auth.uid()));
ALTER POLICY "write own memories" ON public.memories
  WITH CHECK (
    pair_id = (SELECT public.current_pair_id())
    AND author_id = (SELECT auth.uid())
  );

ALTER POLICY "delete own notes" ON public.notes
  USING (author_id = (SELECT auth.uid()));
ALTER POLICY "read pair notes" ON public.notes
  USING (pair_id = (SELECT public.current_pair_id()));
ALTER POLICY "write own notes" ON public.notes
  WITH CHECK (
    pair_id = (SELECT public.current_pair_id())
    AND author_id = (SELECT auth.uid())
  );

ALTER POLICY "read pair moods" ON public.moods
  USING (pair_id = (SELECT public.current_pair_id()));
ALTER POLICY "update own moods" ON public.moods
  USING (
    user_id = (SELECT auth.uid())
    AND pair_id = (SELECT public.current_pair_id())
  )
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND pair_id = (SELECT public.current_pair_id())
  );
ALTER POLICY "write own moods" ON public.moods
  WITH CHECK (
    pair_id = (SELECT public.current_pair_id())
    AND user_id = (SELECT auth.uid())
  );

ALTER POLICY "delete own reactions" ON public.message_reactions
  USING (user_id = (SELECT auth.uid()));
ALTER POLICY "read pair reactions" ON public.message_reactions
  USING (
    EXISTS (
      SELECT 1
      FROM public.messages m
      WHERE m.id = message_reactions.message_id
        AND m.pair_id = (SELECT public.current_pair_id())
        AND (m.expires_at IS NULL OR m.expires_at > now())
    )
  );
ALTER POLICY "write own reactions" ON public.message_reactions
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND EXISTS (
      SELECT 1
      FROM public.messages m
      WHERE m.id = message_reactions.message_id
        AND m.pair_id = (SELECT public.current_pair_id())
    )
  );

ALTER POLICY "read pair receipts" ON public.message_reads
  USING (
    EXISTS (
      SELECT 1
      FROM public.messages m
      WHERE m.id = message_reads.message_id
        AND m.pair_id = (SELECT public.current_pair_id())
    )
  );
ALTER POLICY "update own receipts" ON public.message_reads
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));
ALTER POLICY "write own receipts" ON public.message_reads
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND EXISTS (
      SELECT 1
      FROM public.messages m
      WHERE m.id = message_reads.message_id
        AND m.pair_id = (SELECT public.current_pair_id())
    )
  );

ALTER POLICY "delete own messages" ON public.messages
  USING (
    sender_id = (SELECT auth.uid())
    AND pair_id = (SELECT public.current_pair_id())
  );
ALTER POLICY "edit own messages" ON public.messages
  USING (
    sender_id = (SELECT auth.uid())
    AND pair_id = (SELECT public.current_pair_id())
  )
  WITH CHECK (
    sender_id = (SELECT auth.uid())
    AND pair_id = (SELECT public.current_pair_id())
  );
ALTER POLICY "read pair messages" ON public.messages
  USING (
    pair_id = (SELECT public.current_pair_id())
    AND (expires_at IS NULL OR expires_at > now())
  );

ALTER POLICY "read own or partner profile" ON public.profiles
  USING (
    id = (SELECT auth.uid())
    OR (
      pair_id IS NOT NULL
      AND pair_id = (SELECT public.current_pair_id())
    )
  );
ALTER POLICY "insert own profile" ON public.profiles
  WITH CHECK (id = (SELECT auth.uid()));
ALTER POLICY "update own profile" ON public.profiles
  USING (id = (SELECT auth.uid()))
  WITH CHECK (id = (SELECT auth.uid()));
