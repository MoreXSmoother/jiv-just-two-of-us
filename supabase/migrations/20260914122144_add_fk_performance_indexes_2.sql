-- Reconciles the second FK-performance migration already applied in production.
CREATE INDEX IF NOT EXISTS daily_answers_user_id_idx ON public.daily_answers (user_id);
CREATE INDEX IF NOT EXISTS messages_pinned_by_idx ON public.messages (pinned_by);
CREATE INDEX IF NOT EXISTS messages_reply_to_id_idx ON public.messages (reply_to_id);
CREATE INDEX IF NOT EXISTS messages_sender_id_idx ON public.messages (sender_id);
CREATE INDEX IF NOT EXISTS message_reactions_message_idx ON public.message_reactions (message_id);
CREATE INDEX IF NOT EXISTS message_reactions_user_id_idx ON public.message_reactions (user_id);
CREATE INDEX IF NOT EXISTS message_reads_message_idx ON public.message_reads (message_id);
CREATE INDEX IF NOT EXISTS message_reads_user_id_idx ON public.message_reads (user_id);
CREATE INDEX IF NOT EXISTS call_sessions_callee_status_idx ON public.call_sessions (callee_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS call_sessions_caller_id_idx ON public.call_sessions (caller_id);
CREATE INDEX IF NOT EXISTS call_sessions_pair_status_idx ON public.call_sessions (pair_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS call_ice_candidates_call_created_idx ON public.call_ice_candidates (call_id, created_at);
CREATE INDEX IF NOT EXISTS call_ice_candidates_sender_id_idx ON public.call_ice_candidates (sender_id);
