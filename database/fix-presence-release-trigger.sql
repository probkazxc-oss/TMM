-- Presence state is written explicitly by the client heartbeat and releasePresence().
-- This trigger previously forced presence_status back to 'В сети' whenever
-- last_seen_at changed, including when an account was being marked offline.
DROP TRIGGER IF EXISTS on_tmm_profile_heartbeat ON public.profiles;
