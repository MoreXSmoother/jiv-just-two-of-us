-- Reconciles the third FK-performance migration already applied in production.
-- Keep these indexes idempotent because several may already exist through
-- feature migrations with composite keys that cover the same FK access path.
CREATE INDEX IF NOT EXISTS cycle_entries_user_id_idx ON public.cycle_entries (user_id);
CREATE INDEX IF NOT EXISTS cycle_settings_user_id_idx ON public.cycle_settings (user_id);
CREATE INDEX IF NOT EXISTS memories_pair_id_fk_idx ON public.memories (pair_id);
CREATE INDEX IF NOT EXISTS notes_pair_id_fk_idx ON public.notes (pair_id);
CREATE INDEX IF NOT EXISTS moods_pair_id_fk_idx ON public.moods (pair_id);
CREATE INDEX IF NOT EXISTS profiles_pair_id_fk_idx ON public.profiles (pair_id);
CREATE INDEX IF NOT EXISTS fun_answers_pair_id_fk_idx ON public.fun_answers (pair_id);
CREATE INDEX IF NOT EXISTS fun_challenges_pair_id_fk_idx ON public.fun_challenges (pair_id);
CREATE INDEX IF NOT EXISTS daily_answers_pair_id_fk_idx ON public.daily_answers (pair_id);
CREATE INDEX IF NOT EXISTS messages_pair_id_fk_idx ON public.messages (pair_id);
CREATE INDEX IF NOT EXISTS message_reactions_message_id_fk_idx ON public.message_reactions (message_id);
CREATE INDEX IF NOT EXISTS message_reads_message_id_fk_idx ON public.message_reads (message_id);
CREATE INDEX IF NOT EXISTS call_sessions_pair_id_fk_idx ON public.call_sessions (pair_id);
CREATE INDEX IF NOT EXISTS call_ice_candidates_call_id_fk_idx ON public.call_ice_candidates (call_id);
