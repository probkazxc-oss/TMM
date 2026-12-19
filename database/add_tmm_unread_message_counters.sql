-- Applied to Supabase project wojharzjgqqafxbgjxpu.
-- Server-side unread counters and mark-all-read RPCs for TMM.
create or replace function public.get_tmm_unread_counts()
returns table (conversation_id uuid, unread_count bigint)
language sql stable security invoker
set search_path = ''
as $$
  select m.conversation_id, count(*)::bigint
  from public.messages m
  join public.conversations c on c.id = m.conversation_id
  left join public.message_receipts r
    on r.message_id = m.id and r.user_id = (select auth.uid())
  where (c.participant_a = (select auth.uid()) or c.participant_b = (select auth.uid()))
    and m.sender_id <> (select auth.uid())
    and r.read_at is null
  group by m.conversation_id;
$$;
revoke all on function public.get_tmm_unread_counts() from public, anon;
grant execute on function public.get_tmm_unread_counts() to authenticated;

create or replace function public.mark_tmm_conversation_read(p_conversation_id uuid)
returns bigint
language plpgsql security invoker
set search_path = ''
as $$
declare v_count bigint;
begin
  if (select auth.uid()) is null then raise exception 'Authentication required'; end if;
  if not exists (
    select 1 from public.conversations c
    where c.id = p_conversation_id
      and ((select auth.uid()) = c.participant_a or (select auth.uid()) = c.participant_b)
  ) then raise exception 'Conversation not found or access denied'; end if;
  insert into public.message_receipts (message_id, conversation_id, user_id, delivered_at, read_at)
  select m.id, m.conversation_id, (select auth.uid()), now(), now()
  from public.messages m
  where m.conversation_id = p_conversation_id and m.sender_id <> (select auth.uid())
  on conflict (message_id, user_id) do update
    set delivered_at = coalesce(public.message_receipts.delivered_at, excluded.delivered_at),
        read_at = coalesce(public.message_receipts.read_at, excluded.read_at)
    where public.message_receipts.read_at is null;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;
revoke all on function public.mark_tmm_conversation_read(uuid) from public, anon;
grant execute on function public.mark_tmm_conversation_read(uuid) to authenticated;
