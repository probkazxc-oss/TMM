create table if not exists public.push_devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  device_id text not null check (char_length(device_id) between 8 and 128),
  platform text not null default 'android' check (platform in ('android')),
  fcm_token text not null check (char_length(fcm_token) between 20 and 4096),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, device_id)
);

create index if not exists push_devices_user_id_idx on public.push_devices(user_id);

alter table public.push_devices enable row level security;

drop policy if exists "Users manage their own push devices" on public.push_devices;
create policy "Users manage their own push devices"
  on public.push_devices
  for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

grant select, insert, update, delete on public.push_devices to authenticated;
revoke all on public.push_devices from anon;
