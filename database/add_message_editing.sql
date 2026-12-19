-- Add a timestamp to messages that have been edited.
alter table public.messages
  add column if not exists edited_at timestamptz null;
