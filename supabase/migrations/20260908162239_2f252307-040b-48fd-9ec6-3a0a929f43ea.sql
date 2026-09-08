ALTER TABLE public.memories
  ADD COLUMN IF NOT EXISTS media_type text NOT NULL DEFAULT 'photo';

ALTER TABLE public.memories
  ADD CONSTRAINT memories_media_type_check CHECK (media_type IN ('photo','video'));