create table if not exists public.message_receipts (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references public.messages(id) on delete cascade,
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  delivered_at timestamptz,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  constraint message_receipts_message_user_key unique (message_id, user_id),
  constraint message_receipts_read_requires_delivery check (read_at is null or delivered_at is not null)
);
create index if not exists message_receipts_conversation_user_idx
  on public.message_receipts (conversation_id, user_id, message_id);
alter table public.message_receipts enable row level security;
grant select, insert, update on public.message_receipts to authenticated;

create policy "Conversation participants can read message receipts"
on public.message_receipts for select to authenticated
using (exists (
  select 1 from public.conversations c
  where c.id = message_receipts.conversation_id
    and ((select auth.uid()) = c.participant_a or (select auth.uid()) = c.participant_b)
));
create policy "Recipients can create their own message receipts"
on public.message_receipts for insert to authenticated
with check (
  user_id = (select auth.uid())
  and exists (
    select 1 from public.messages m
    join public.conversations c on c.id = m.conversation_id
    where m.id = message_receipts.message_id
      and m.conversation_id = message_receipts.conversation_id
      and m.sender_id <> (select auth.uid())
      and ((select auth.uid()) = c.participant_a or (select auth.uid()) = c.participant_b)
  )
);
create policy "Recipients can update their own message receipts"
on public.message_receipts for update to authenticated
using (
  user_id = (select auth.uid())
  and exists (
    select 1 from public.messages m
    join public.conversations c on c.id = m.conversation_id
    where m.id = message_receipts.message_id
      and m.conversation_id = message_receipts.conversation_id
      and m.sender_id <> (select auth.uid())
      and ((select auth.uid()) = c.participant_a or (select auth.uid()) = c.participant_b)
  )
)
with check (
  user_id = (select auth.uid())
  and exists (
    select 1 from public.messages m
    join public.conversations c on c.id = m.conversation_id
    where m.id = message_receipts.message_id
      and m.conversation_id = message_receipts.conversation_id
      and m.sender_id <> (select auth.uid())
      and ((select auth.uid()) = c.participant_a or (select auth.uid()) = c.participant_b)
  )
);

create table if not exists public.conversation_settings (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  notifications_enabled boolean not null default true,
  updated_at timestamptz not null default now(),
  constraint conversation_settings_user_conversation_key unique (user_id, conversation_id)
);
create index if not exists conversation_settings_user_idx
  on public.conversation_settings (user_id, conversation_id);
alter table public.conversation_settings enable row level security;
grant select, insert, update, delete on public.conversation_settings to authenticated;
create policy "Users can read their conversation settings"
on public.conversation_settings for select to authenticated
using (
  user_id = (select auth.uid())
  and exists (
    select 1 from public.conversations c
    where c.id = conversation_settings.conversation_id
      and ((select auth.uid()) = c.participant_a or (select auth.uid()) = c.participant_b)
  )
);
create policy "Users can create their conversation settings"
on public.conversation_settings for insert to authenticated
with check (
  user_id = (select auth.uid())
  and exists (
    select 1 from public.conversations c
    where c.id = conversation_settings.conversation_id
      and ((select auth.uid()) = c.participant_a or (select auth.uid()) = c.participant_b)
  )
);
create policy "Users can update their conversation settings"
on public.conversation_settings for update to authenticated
using (user_id = (select auth.uid()))
with check (
  user_id = (select auth.uid())
  and exists (
    select 1 from public.conversations c
    where c.id = conversation_settings.conversation_id
      and ((select auth.uid()) = c.participant_a or (select auth.uid()) = c.participant_b)
  )
);
create policy "Users can delete their conversation settings"
on public.conversation_settings for delete to authenticated
using (user_id = (select auth.uid()));

drop policy if exists "Senders can add their own attachments" on public.message_attachments;
create policy "Senders can add their own attachments"
on public.message_attachments for insert to authenticated
with check (
  uploader_id = (select auth.uid())
  and exists (
    select 1 from public.messages m
    where m.id = message_attachments.message_id
      and m.conversation_id = message_attachments.conversation_id
      and m.sender_id = (select auth.uid())
  )
);

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'message_receipts'
  ) then
    alter publication supabase_realtime add table public.message_receipts;
  end if;
end $$;
