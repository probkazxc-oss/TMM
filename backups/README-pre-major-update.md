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

## Subsequent additive database changes (not part of the source snapshot)

The production Supabase database received additive migrations while the feature branch is being prepared:
- `20261219121328_major_update_chat_receipts_and_preferences`
- `202612191219xx_tighten_message_receipts_update_policy` (exact version is in Supabase migration history)
- `secure_profile_directory_view` (exact version is in Supabase migration history)

Rollback scope:
- `rollback-major-update.sql` removes only `conversation_settings` and `message_receipts`.
- The corrected attachment INSERT policy and SECURITY INVOKER view are intentional security fixes and should remain.
- No existing messages, profiles, contacts, Auth users, or Storage objects were deleted or rewritten.
- Supabase Auth users and Storage object bytes are not included in the GitHub source snapshot.
