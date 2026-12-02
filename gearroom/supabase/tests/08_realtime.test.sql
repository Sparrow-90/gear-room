begin;
\set helpers_included 1
\ir _helpers.sql
select plan(23);

-- all workspace tables are published
select is(
  (select count(*)::int from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public'
      and tablename in ('assets','loans','issues','fixtures','slots','rooms','activity_events',
                        'memberships','invitations','invite_links','profiles','workspaces')),
  12, 'all 12 workspace tables are in supabase_realtime');

select is((select count(*)::int from pg_publication_tables
            where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t),
          1, t || ' is published')
from unnest(array['assets','loans','issues','fixtures','slots','rooms','activity_events',
                  'memberships','invitations','invite_links','profiles','workspaces']) as t;

-- tables with workspace_id have REPLICA IDENTITY FULL
select is((select relreplident::text from pg_class where oid = ('public.' || t)::regclass),
          'f', t || ' has replica identity full')
from unnest(array['assets','loans','issues','fixtures','slots','rooms','activity_events',
                  'memberships','invitations','invite_links']) as t;

select * from finish();
rollback;
