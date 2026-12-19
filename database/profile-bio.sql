-- Add editable profile description and expose it to authenticated profile-directory readers.
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS bio text NOT NULL DEFAULT '';

ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_bio_length_check
  CHECK (char_length(bio) <= 160);

CREATE OR REPLACE VIEW public.profile_directory AS
SELECT
  id,
  username,
  display_name,
  avatar_path,
  CASE
    WHEN show_online_status
      AND presence_status = 'В сети'
      AND last_seen_at >= now() - interval '2 minutes'
    THEN 'В сети'
    WHEN show_last_seen
      AND last_seen_at >= now() - interval '24 hours'
    THEN 'Был недавно'
    ELSE 'Не в сети'
  END AS status,
  last_seen_at,
  bio
FROM public.profiles;
