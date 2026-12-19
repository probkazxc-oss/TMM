-- TMM major update rollback (2026-12-19)
-- Removes only additive tables introduced by migration 20261219121328.
-- Existing profiles, conversations, messages, contacts, attachments and storage objects are untouched.
drop table if exists public.conversation_settings cascade;
drop table if exists public.message_receipts cascade;

-- The attachment INSERT policy was corrected to compare the message conversation
-- with the attachment conversation. Keep this security fix during rollback.
