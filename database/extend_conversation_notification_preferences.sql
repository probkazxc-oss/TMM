alter table public.conversation_settings
  add column if not exists sound_enabled boolean not null default true,
  add column if not exists vibration_enabled boolean not null default true,
  add column if not exists show_message_preview boolean not null default true;

comment on column public.conversation_settings.sound_enabled is
  'Whether push notifications for this conversation use sound.';
comment on column public.conversation_settings.vibration_enabled is
  'Whether push notifications for this conversation use vibration.';
comment on column public.conversation_settings.show_message_preview is
  'Whether notification content may include message text for this conversation.';
