alter table public.messages
  add column if not exists reply_to_message_id uuid null
    references public.messages(id) on delete set null,
  add column if not exists reply_to_body text null,
  add column if not exists reply_to_sender_id uuid null,
  add column if not exists reply_to_message_type text null;

create index if not exists messages_reply_to_message_idx
  on public.messages (reply_to_message_id)
  where reply_to_message_id is not null;

create or replace function public.tmm_capture_reply_snapshot()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_body text;
  v_sender_id uuid;
  v_message_type text;
begin
  if new.reply_to_message_id is null then
    if tg_op = 'INSERT' then
      new.reply_to_body := null;
      new.reply_to_sender_id := null;
      new.reply_to_message_type := null;
    end if;
    return new;
  end if;

  select m.body, m.sender_id, m.message_type
    into v_body, v_sender_id, v_message_type
  from public.messages as m
  where m.id = new.reply_to_message_id
    and m.conversation_id = new.conversation_id;

  if not found then
    -- Preserve the quote snapshot for an offline reply whose target was deleted.
    new.reply_to_message_id := null;
    return new;
  end if;

  new.reply_to_body := coalesce(v_body, case when v_message_type = 'image' then 'Фотография' else '' end);
  new.reply_to_sender_id := v_sender_id;
  new.reply_to_message_type := v_message_type;
  return new;
end;
$$;

drop trigger if exists tmm_capture_reply_snapshot on public.messages;
create trigger tmm_capture_reply_snapshot
before insert or update of reply_to_message_id, conversation_id
on public.messages
for each row
execute function public.tmm_capture_reply_snapshot();
