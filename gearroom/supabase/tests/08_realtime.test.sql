begin;
\set helpers_included 1
\ir _helpers.sql
select plan(49);

-- The signal triggers are deferred to commit; fire them per statement so this (rolled back) test sees their effect.
set constraints all immediate;

\set wsa '''11111111-1111-1111-1111-111111111111'''
\set wsb '''22222222-2222-2222-2222-222222222222'''

-- ===== publication: only the signal table =====
select is(
  (select array_agg(tablename::text order by tablename) from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public'),
  array['realtime_signals'], 'supabase_realtime publishes only realtime_signals');

-- only inserts and updates are published: no DELETE event (e.g. a workspace-delete cascade) ever leaves the database
select is(
  (select array[pubinsert, pubupdate, pubdelete, pubtruncate] from pg_publication where pubname = 'supabase_realtime'),
  array[true, true, false, false], 'supabase_realtime publishes insert and update only (no delete, no truncate)');

-- the signal trigger function runs as its owner with an empty search_path, and clients cannot call it
select is((select prosecdef from pg_proc where oid = 'public.realtime_signal()'::regprocedure), true,
  'realtime_signal() is security definer');
select is((select proconfig from pg_proc where oid = 'public.realtime_signal()'::regprocedure), array['search_path=""'],
  'realtime_signal() pins search_path to empty');
select is(has_function_privilege('authenticated', 'public.realtime_signal()', 'execute'), false,
  'authenticated cannot execute realtime_signal()');
select is(has_function_privilege('anon', 'public.realtime_signal()', 'execute'), false,
  'anon cannot execute realtime_signal()');

-- the former per-table setup is gone: replica identity back to default
select is((select relreplident::text from pg_class where oid = ('public.' || t)::regclass),
          'd', t || ' has default replica identity')
from unnest(array['assets','loans','issues','fixtures','slots','rooms','activity_events',
                  'memberships','invitations','invite_links']) as t;

-- ===== table access =====
select is((select relrowsecurity from pg_class where oid = 'public.realtime_signals'::regclass), true, 'RLS enabled');
select is(has_table_privilege('anon', 'public.realtime_signals', 'select'), false, 'anon cannot select');
select is(has_table_privilege('authenticated', 'public.realtime_signals', 'select'), true, 'authenticated can select');
select is(has_table_privilege('authenticated', 'public.realtime_signals', 'insert, update, delete'), false,
  'authenticated cannot write');
select is((select count(*)::int from pg_trigger
            where tgname = 'realtime_signal' and tgdeferrable and tginitdeferred and not tgisinternal), 12,
  '12 deferred signal triggers (one per watched table)');

-- ===== which workspace a statement signals =====
-- Runs `stmt` as the current role and reports whose seq moved: 'A', 'B', 'AB' or 'none'.
create function pg_temp.bumped(stmt text) returns text language plpgsql as $$
declare
  a0 bigint := coalesce((select seq from public.realtime_signals where workspace_id = '11111111-1111-1111-1111-111111111111'), -1);
  b0 bigint := coalesce((select seq from public.realtime_signals where workspace_id = '22222222-2222-2222-2222-222222222222'), -1);
  a1 bigint;
  b1 bigint;
begin
  execute stmt;
  a1 := coalesce((select seq from public.realtime_signals where workspace_id = '11111111-1111-1111-1111-111111111111'), -1);
  b1 := coalesce((select seq from public.realtime_signals where workspace_id = '22222222-2222-2222-2222-222222222222'), -1);
  return case when a1 <> a0 and b1 <> b0 then 'AB' when a1 <> a0 then 'A' when b1 <> b0 then 'B' else 'none' end;
end $$;
grant execute on function pg_temp.bumped(text) to authenticated;

select is(pg_temp.bumped($$ update public.assets set name = name where workspace_id = '11111111-1111-1111-1111-111111111111' $$), 'A', 'assets update → A');
select is(pg_temp.bumped($$ update public.assets set name = name where workspace_id = '22222222-2222-2222-2222-222222222222' $$), 'B', 'assets update in B → B');
select is(pg_temp.bumped($$ insert into public.loans (id, workspace_id, asset_id, borrower_id)
  values ('cccccccc-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'aaaaaaaa-0000-0000-0000-000000000001',
          tests.uid('piotrek@studio-a.test')) $$), 'A', 'loans insert → A');
select is(pg_temp.bumped($$ update public.loans set returned_at = now() where id = 'cccccccc-0000-0000-0000-000000000001' $$), 'A', 'loans update → A');
select is(pg_temp.bumped($$ delete from public.loans where id = 'cccccccc-0000-0000-0000-000000000001' $$), 'A', 'loans delete → A');
select is(pg_temp.bumped($$ insert into public.issues (workspace_id, asset_id, reporter_id, description)
  values ('11111111-1111-1111-1111-111111111111', 'aaaaaaaa-0000-0000-0000-000000000002', tests.uid('piotrek@studio-a.test'), 'x') $$), 'A', 'issues insert → A');
select is(pg_temp.bumped($$ insert into public.activity_events (workspace_id, actor_id, action, operation_id)
  values ('11111111-1111-1111-1111-111111111111', tests.uid('mateusz@studio-a.test'), 'LAYOUT_SAVED', 'op-sig') $$), 'A', 'activity_events insert → A');
select is(pg_temp.bumped($$ update public.fixtures set label = label where workspace_id = '11111111-1111-1111-1111-111111111111' $$), 'A', 'fixtures update → A');
select is(pg_temp.bumped($$ update public.slots set label = label where workspace_id = '11111111-1111-1111-1111-111111111111' $$), 'A', 'slots update → A');
select is(pg_temp.bumped($$ update public.rooms set name = name where workspace_id = '11111111-1111-1111-1111-111111111111' $$), 'A', 'rooms update → A');
select is(pg_temp.bumped($$ update public.memberships set role = role where user_id = tests.uid('piotrek@studio-a.test') $$), 'A', 'memberships update → A');
select is(pg_temp.bumped($$ insert into public.invitations (id, workspace_id, email, invited_by)
  values ('cccccccc-0000-0000-0000-000000000002', '11111111-1111-1111-1111-111111111111', 'x@x.test', tests.uid('mateusz@studio-a.test')) $$), 'A', 'invitations insert → A');
select is(pg_temp.bumped($$ delete from public.invitations where id = 'cccccccc-0000-0000-0000-000000000002' $$), 'A', 'invitations delete → A');
select is(pg_temp.bumped($$ insert into public.invite_links (workspace_id, token, created_by)
  values ('11111111-1111-1111-1111-111111111111', 'sig-token', tests.uid('mateusz@studio-a.test')) $$), 'A', 'invite_links insert → A');
select is(pg_temp.bumped($$ update public.workspaces set name = name where id = '11111111-1111-1111-1111-111111111111' $$), 'A', 'workspaces update → A');
select is(pg_temp.bumped($$ update public.profiles set display_name = display_name where id = tests.uid('mateusz@studio-a.test') $$), 'A', 'profile of an A member → A');
select is(pg_temp.bumped($$ update public.profiles set display_name = display_name where id = tests.uid('ania@studio-b.test') $$), 'B', 'profile of a B member → B');
select is(pg_temp.bumped($$ update public.memberships set workspace_id = '22222222-2222-2222-2222-222222222222'
  where user_id = tests.uid('albert@studio-a.test') $$), 'AB', 'membership moved: old and new workspace');
select is(pg_temp.bumped($$ update public.memberships set workspace_id = '11111111-1111-1111-1111-111111111111'
  where user_id = tests.uid('albert@studio-a.test') $$), 'AB', 'membership moved back');
select is(pg_temp.bumped($$ delete from public.memberships where user_id = tests.uid('albert@studio-a.test') $$), 'A', 'memberships delete → A');

-- a whole workspace can still be deleted (cascaded rows must not re-create its signal row)
insert into public.workspaces (id, name) values ('99999999-9999-9999-9999-999999999999', 'Z');
insert into public.rooms (workspace_id, name) values ('99999999-9999-9999-9999-999999999999', 'Z');
select is((select count(*)::int from public.realtime_signals where workspace_id = '99999999-9999-9999-9999-999999999999'), 1,
  'a new workspace gets a signal row');
select lives_ok($$ delete from public.workspaces where id = '99999999-9999-9999-9999-999999999999' $$, 'workspace delete works');
select is((select count(*)::int from public.realtime_signals where workspace_id = '99999999-9999-9999-9999-999999999999'), 0,
  'deleted workspace leaves no signal row');

-- ===== through an RPC, as a user =====
select tests.login_as('mateusz@studio-a.test');
select is(pg_temp.bumped($$ select public.checkout_asset('aaaaaaaa-0000-0000-0000-000000000003', gen_random_uuid()) $$), 'A',
  'checkout_asset by Mateusz → A only');
select is((select count(*)::int from realtime_signals), 1, 'Mateusz sees only his signal row');
select tests.logout();

-- ===== visibility =====
select tests.login_as('ania@studio-b.test');
select is((select count(*)::int from realtime_signals where workspace_id = :wsa), 0, 'Ania cannot select Studio A''s signal');
select is((select count(*)::int from realtime_signals where workspace_id = :wsb), 1, 'Ania sees her own signal');
select throws_ok($$ update public.realtime_signals set seq = 0 $$, '42501', null, 'Ania cannot write signals');
select tests.logout();

select * from finish();
rollback;
