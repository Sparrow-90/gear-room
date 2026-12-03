-- Etap 4: Realtime. Publish workspace tables (idempotent) and make DELETE events
-- filterable by workspace_id via REPLICA IDENTITY FULL.
do $$
declare
  t text;
begin
  foreach t in array array['assets','loans','issues','fixtures','slots','rooms','activity_events',
                           'memberships','invitations','invite_links','profiles','workspaces']
  loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- profiles and workspaces have no workspace_id: default identity is enough.
alter table public.assets replica identity full;
alter table public.loans replica identity full;
alter table public.issues replica identity full;
alter table public.fixtures replica identity full;
alter table public.slots replica identity full;
alter table public.rooms replica identity full;
alter table public.activity_events replica identity full;
alter table public.memberships replica identity full;
alter table public.invitations replica identity full;
alter table public.invite_links replica identity full;
