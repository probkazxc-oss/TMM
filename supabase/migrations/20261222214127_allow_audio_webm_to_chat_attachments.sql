-- Voice notes reuse the existing private chat-attachments bucket and message_attachments table.
-- Keep the existing participant RLS policies and size limit unchanged.
update storage.buckets
set allowed_mime_types = case
  when allowed_mime_types is null then array['audio/webm']::text[]
  when 'audio/webm' = any(allowed_mime_types) then allowed_mime_types
  else array_append(allowed_mime_types, 'audio/webm')
end
where id = 'chat-attachments';
