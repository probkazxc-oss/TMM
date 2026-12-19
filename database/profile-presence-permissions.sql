-- Allow authenticated users to change only their own presence status.
-- The existing row-level policy still restricts updates to auth.uid() = profiles.id.
grant update (presence_status) on table public.profiles to authenticated;
