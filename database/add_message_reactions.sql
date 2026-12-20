create table if not exists public.message_reactions (
  message_id uuid not null references public.messages(id) on delete cascade,
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  emoji text not null check (emoji in ('❤️','👍','👎','🤙','😂','😤','🫪','🔥')),
  created_at timestamptz not null default now(),
  primary key (message_id, user_id)
);

create index if not exists message_reactions_conversation_message_idx
  on public.message_reactions (conversation_id, message_id);

alter table public.message_reactions enable row level security;

drop policy if exists "Conversation participants can read reactions" on public.message_reactions;
create policy "Conversation participants can read reactions"
on public.message_reactions for select to authenticated
using (exists (
  select 1 from public.conversations c
  where c.id = message_reactions.conversation_id
    and (c.participant_a = (select auth.uid()) or c.participant_b = (select auth.uid()))
));

drop policy if exists "Users can add their own reactions" on public.message_reactions;
create policy "Users can add their own reactions"
on public.message_reactions for insert to authenticated
with check (
  user_id = (select auth.uid())
  and exists (
    select 1 from public.messages m
    join public.conversations c on c.id = m.conversation_id
    where m.id = message_reactions.message_id
      and m.conversation_id = message_reactions.conversation_id
      and (c.participant_a = (select auth.uid()) or c.participant_b = (select auth.uid()))
  )
);

drop policy if exists "Users can change their own reactions" on public.message_reactions;
create policy "Users can change their own reactions"
on public.message_reactions for update to authenticated
using (user_id = (select auth.uid()))
with check (
  user_id = (select auth.uid())
  and exists (
    select 1 from public.messages m
    join public.conversations c on c.id = m.conversation_id
    where m.id = message_reactions.message_id
      and m.conversation_id = message_reactions.conversation_id
      and (c.participant_a = (select auth.uid()) or c.participant_b = (select auth.uid()))
  )
);

drop policy if exists "Users can remove their own reactions" on public.message_reactions;
create policy "Users can remove their own reactions"
on public.message_reactions for delete to authenticated
using (user_id = (select auth.uid()));

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'message_reactions'
  ) then
    alter publication supabase_realtime add table public.message_reactions;
  end if;
end $$;
