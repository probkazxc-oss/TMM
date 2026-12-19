alter table public.profiles
  add column if not exists show_last_seen boolean not null default true,
  add column if not exists show_online_status boolean not null default true;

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
      and last_seen_at >= now() - interval '2 minutes' then 'В сети'
    when show_last_seen and last_seen_at >= now() - interval '24 hours' then 'Был недавно'
    else 'Не в сети'
  end as status
from public.profiles;
