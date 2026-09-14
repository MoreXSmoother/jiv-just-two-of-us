create unique index if not exists messages_call_history_unique_idx
on public.messages ((metadata->>'callId'))
where message_kind = 'system' and metadata ? 'callId';
