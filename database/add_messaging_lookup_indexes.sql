create index if not exists message_reactions_user_idx
  on public.message_reactions (user_id);
create index if not exists message_receipts_user_message_idx
  on public.message_receipts (user_id, message_id);
create index if not exists conversation_settings_conversation_idx
  on public.conversation_settings (conversation_id);