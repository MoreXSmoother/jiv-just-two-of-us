-- Break the chat Realtime RLS cycle.
-- realtime.messages policies previously queried profiles directly; profiles RLS
-- itself depends on current_pair_id(), which reads profiles. Keep the lookup
-- behind a tightly scoped SECURITY DEFINER helper so Realtime auth does not
-- recursively evaluate profiles policies.

CREATE OR REPLACE FUNCTION public.user_in_pair(_pair_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.id = (SELECT auth.uid())
      AND p.pair_id = _pair_id
  );
$$;

REVOKE ALL ON FUNCTION public.user_in_pair(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.user_in_pair(uuid) TO authenticated;

DROP POLICY IF EXISTS chat_realtime_receive ON realtime.messages;
DROP POLICY IF EXISTS chat_realtime_send ON realtime.messages;

CREATE POLICY chat_realtime_receive ON realtime.messages
FOR SELECT TO authenticated
USING (
  extension = ANY (ARRAY['broadcast'::text, 'presence'::text])
  AND (SELECT public.user_in_pair((split_part(realtime.topic(), ':'::text, 2))::uuid))
);

CREATE POLICY chat_realtime_send ON realtime.messages
FOR INSERT TO authenticated
WITH CHECK (
  extension = ANY (ARRAY['broadcast'::text, 'presence'::text])
  AND (SELECT public.user_in_pair((split_part(realtime.topic(), ':'::text, 2))::uuid))
);
