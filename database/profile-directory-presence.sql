-- Keep profile presence accurate when a client stops sending heartbeats.
-- The directory exposes the last-seen timestamp so clients can refresh cached
-- conversation status without guessing from stale display strings.
create or replace view public.profile_directory
with (security_invoker = true)
as
select
  id,
  username,
  display_name,
  avatar_path,
  case
    when show_online_status
      and presence_status = 'В сети'
      and last_seen_at >= now() - interval '2 minutes'
      then 'В сети'
    when show_last_seen
      and last_seen_at >= now() - interval '24 hours'
      then 'Был недавно'
    else 'Не в сети'
  end as status,
  last_seen_at,
  bio
from public.profiles;
