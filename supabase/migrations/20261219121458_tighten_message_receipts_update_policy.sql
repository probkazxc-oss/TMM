drop policy if exists "Recipients can update their own message receipts" on public.message_receipts;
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
