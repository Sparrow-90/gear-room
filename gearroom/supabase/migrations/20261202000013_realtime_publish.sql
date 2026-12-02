-- Etap 4: the Realtime publication sends only INSERT and UPDATE.
-- Clients never delete signal rows; the only DELETE on realtime_signals is the cascade of a workspace delete, and
-- Realtime does not check DELETE events against RLS. Not publishing deletes (and truncates) at all means even that
-- event never reaches anyone.
alter publication supabase_realtime set (publish = 'insert, update');
