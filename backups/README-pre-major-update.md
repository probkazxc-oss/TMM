# TMM pre-major-update backup

- Created: 2026-12-19
- Source snapshot branch: `backup/pre-major-update-2026-12-19`
- Active development branch: `feature/major-update-2026-12-19`
- Production source branch: `main`
- Supabase project: `wojharzjgqqafxbgjxpu`
- Database migration added: `20261219121328_major_update_chat_receipts_and_preferences`
- Existing user tables were not rewritten or deleted.
- Existing media bucket: private `chat-attachments`.
- Existing attachment metadata table: `public.message_attachments`.
- Database changes in this update are additive; see `rollback-major-update.sql` to remove the two newly added tables.
- Note: GitHub branch snapshots source code, not Supabase Auth users or Storage object bytes. Supabase production data remains in place and has not been copied to a development branch.
