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
