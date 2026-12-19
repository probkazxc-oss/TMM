-- TMM major update rollback (2026-12-19)
-- Removes only the additive tables introduced for this update.
-- Existing messages, profiles, contacts, Auth users, attachments and Storage objects remain untouched.
drop table if exists public.conversation_settings cascade;
drop table if exists public.message_receipts cascade;

-- Keep these independent security fixes:
-- 1. Corrected INSERT policy on public.message_attachments.
-- 2. SECURITY INVOKER on public.profile_directory and its column-level SELECT grant.
