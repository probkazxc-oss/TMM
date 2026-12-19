-- Keep profile presence accurate when a client stops sending heartbeats.
-- A client explicitly marks its own profile offline on account switch/exit.
-- This view also expires stale "online" states after missed heartbeats.
create or replace view public.profile_directory as
select
  id,
  username,
  display_name,
  avatar_path,
  case
    when presence_status = 'Не в сети' then 'Не в сети'
    when last_seen_at >= now() - interval '2 minutes' then 'В сети'
    when last_seen_at >= now() - interval '24 hours' then 'Был недавно'
    else 'Не в сети'
  end as status
from public.profiles;
