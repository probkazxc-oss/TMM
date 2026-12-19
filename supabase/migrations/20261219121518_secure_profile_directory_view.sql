create or replace view public.profile_directory
with (security_invoker = true)
as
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
