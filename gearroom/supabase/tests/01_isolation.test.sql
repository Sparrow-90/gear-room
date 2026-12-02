begin;
\set helpers_included 1
\ir _helpers.sql
select plan(62);

-- Extra rows as postgres so isolation of loans/issues/events is meaningful (rolled back).
insert into public.loans (workspace_id, asset_id, borrower_id, checked_out_at)
  values ('11111111-1111-1111-1111-111111111111', 'aaaaaaaa-0000-0000-0000-000000000001', tests.uid('piotrek@studio-a.test'), now());
insert into public.issues (workspace_id, asset_id, reporter_id, description, status)
  values ('11111111-1111-1111-1111-111111111111', 'aaaaaaaa-0000-0000-0000-000000000002', tests.uid('piotrek@studio-a.test'), 'x', 'OPEN');
insert into public.activity_events (workspace_id, asset_id, actor_id, action, operation_id)
  values ('11111111-1111-1111-1111-111111111111', 'aaaaaaaa-0000-0000-0000-000000000001', tests.uid('piotrek@studio-a.test'), 'CHECKOUT', 'op-1');

-- RLS enabled everywhere in public
select is((select count(*)::int from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity), 0, 'RLS enabled on every public table');

-- Studio A: same data for each member
select tests.login_as('mateusz@studio-a.test');
select is((select count(*)::int from assets), 3, 'Mateusz: 3 assets');
select is((select count(*)::int from fixtures), 1, 'Mateusz: 1 fixture');
select is((select count(*)::int from slots), 9, 'Mateusz: 9 slots');
select is(public.current_workspace_id(), '11111111-1111-1111-1111-111111111111'::uuid, 'Mateusz: current workspace');
select is(public.is_admin(), true, 'Mateusz is admin');
select is((select count(*)::int from loans), 1, 'Mateusz: sees loan');
select is((select count(*)::int from invitations), 0, 'admin can query invitations');
select tests.logout();
select tests.login_as('piotrek@studio-a.test');
select is((select count(*)::int from assets), 3, 'Piotrek: 3 assets');
select is((select count(*)::int from fixtures), 1, 'Piotrek: 1 fixture');
select is((select count(*)::int from slots), 9, 'Piotrek: 9 slots');
select is(public.is_admin(), false, 'Piotrek is not admin');
select tests.logout();
select tests.login_as('albert@studio-a.test');
select is((select count(*)::int from assets), 3, 'Albert: 3 assets');
select is((select count(*)::int from fixtures), 1, 'Albert: 1 fixture');
select is((select count(*)::int from slots), 9, 'Albert: 9 slots');
select tests.logout();

-- Studio B
select tests.login_as('ania@studio-b.test');
select is((select count(*)::int from assets), 2, 'Ania: 2 assets');
select is((select count(*)::int from assets where workspace_id = '11111111-1111-1111-1111-111111111111'), 0, 'Ania: 0 assets of A');
select is((select count(*)::int from fixtures where workspace_id = '11111111-1111-1111-1111-111111111111'), 0, 'Ania: 0 fixtures of A');
select is((select count(*)::int from slots where workspace_id = '11111111-1111-1111-1111-111111111111'), 0, 'Ania: 0 slots of A');
select is((select count(*)::int from loans where workspace_id = '11111111-1111-1111-1111-111111111111'), 0, 'Ania: 0 loans of A');
select is((select count(*)::int from issues where workspace_id = '11111111-1111-1111-1111-111111111111'), 0, 'Ania: 0 issues of A');
select is((select count(*)::int from activity_events where workspace_id = '11111111-1111-1111-1111-111111111111'), 0, 'Ania: 0 events of A');
select is((select count(*)::int from memberships where workspace_id = '11111111-1111-1111-1111-111111111111'), 0, 'Ania: 0 memberships of A');
select is((select count(*)::int from rooms where workspace_id = '11111111-1111-1111-1111-111111111111'), 0, 'Ania: 0 rooms of A');
select is((select count(*)::int from workspaces where id = '11111111-1111-1111-1111-111111111111'), 0, 'Ania: 0 workspaces A');
select is((select count(*)::int from workspaces), 1, 'Ania: sees only her workspace');
select is((select count(*)::int from memberships), 2, 'Ania: 2 memberships (B)');
select is((select count(*)::int from profiles where email = 'ania@studio-b.test'), 1, 'Ania sees herself');
select is((select count(*)::int from profiles where email = 'ola@studio-b.test'), 1, 'Ania sees Ola');
select is((select count(*)::int from profiles where email = 'mateusz@studio-a.test'), 0, 'Ania does not see Mateusz');
select is((select count(*)::int from profiles), 2, 'Ania sees exactly 2 profiles');
select tests.logout();
select tests.login_as('ola@studio-b.test');
select is((select count(*)::int from assets), 2, 'Ola: 2 assets');
select is((select count(*)::int from invitations), 0, 'member: no invitations visible');
select tests.logout();

-- Bartek
select tests.login_as('bartek@bartek.test');
select is((select count(*)::int from assets), 1, 'Bartek: 1 asset');
select is((select count(*)::int from fixtures), 1, 'Bartek: 1 fixture');
select is((select count(*)::int from slots), 3, 'Bartek: 3 slots');
select tests.logout();

-- invitations / invite_links visible only to the admin of the workspace
-- Robust to pre-existing data (e.g. after the E2E): drop any active link so ours can be inserted,
-- and scope the counts to the rows this test creates.
update public.invite_links set revoked_at = now()
  where workspace_id = '11111111-1111-1111-1111-111111111111' and revoked_at is null;
insert into public.invitations (workspace_id, email, role, invited_by)
  values ('11111111-1111-1111-1111-111111111111', 'x@x.test', 'member', tests.uid('mateusz@studio-a.test'));
insert into public.invite_links (workspace_id, token, created_by)
  values ('11111111-1111-1111-1111-111111111111', 'tok-1', tests.uid('mateusz@studio-a.test'));
select tests.login_as('mateusz@studio-a.test');
select is((select count(*)::int from invitations where email = 'x@x.test'), 1, 'admin A sees invitation');
select is((select count(*)::int from invite_links where token = 'tok-1'), 1, 'admin A sees invite link');
select tests.logout();
select tests.login_as('piotrek@studio-a.test');
select is((select count(*)::int from invitations where email = 'x@x.test'), 0, 'member A does not see invitations');
select is((select count(*)::int from invite_links where token = 'tok-1'), 0, 'member A does not see invite links');
select tests.logout();
select tests.login_as('ania@studio-b.test');
select is((select count(*)::int from invitations where email = 'x@x.test'), 0, 'admin B does not see A invitations');
select is((select count(*)::int from invite_links where token = 'tok-1'), 0, 'admin B does not see A invite links');
select tests.logout();

-- Zosia: no organisation
select tests.login_as('zosia@nowa.test');
select is(public.current_workspace_id(), null::uuid, 'Zosia: no workspace');
select is(public.is_admin(), false, 'Zosia: not admin');
select is((select count(*)::int from assets), 0, 'Zosia: 0 assets');
select is((select count(*)::int from fixtures), 0, 'Zosia: 0 fixtures');
select is((select count(*)::int from slots), 0, 'Zosia: 0 slots');
select is((select count(*)::int from loans), 0, 'Zosia: 0 loans');
select is((select count(*)::int from issues), 0, 'Zosia: 0 issues');
select is((select count(*)::int from activity_events), 0, 'Zosia: 0 events');
select is((select count(*)::int from memberships), 0, 'Zosia: 0 memberships');
select is((select count(*)::int from rooms), 0, 'Zosia: 0 rooms');
select is((select count(*)::int from workspaces), 0, 'Zosia: 0 workspaces');
select is((select count(*)::int from invitations) + (select count(*)::int from invite_links), 0, 'Zosia: 0 invitations/links');
select is((select count(*)::int from profiles), 1, 'Zosia: only own profile');
select tests.logout();

-- Direct writes denied for a logged-in admin
select tests.login_as('mateusz@studio-a.test');
select throws_ok($$insert into assets (workspace_id, asset_code, name, category, status) values ('11111111-1111-1111-1111-111111111111','GR-9999','x','camera','AVAILABLE')$$, null, null, 'insert into assets denied');
select throws_ok($$update assets set status = 'AVAILABLE'$$, null, null, 'update assets denied');
select throws_ok($$delete from loans$$, null, null, 'delete from loans denied');
select throws_ok($$insert into memberships (user_id, workspace_id, role) values (tests.uid('zosia@nowa.test'), '11111111-1111-1111-1111-111111111111', 'member')$$, null, null, 'insert into memberships denied');
select tests.logout();

-- One organisation per person
select throws_ok($$insert into public.memberships (user_id, workspace_id, role) values (tests.uid('mateusz@studio-a.test'), '22222222-2222-2222-2222-222222222222', 'member')$$, '23505', null, 'second membership violates uniqueness');

-- Profile trigger
insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data)
  values ('f0000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'nowy@x.test', '{"name": "Nowy"}');
insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data)
  values ('f0000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'bez.imienia@x.test', '{}');
select is((select display_name from public.profiles where id = 'f0000000-0000-0000-0000-000000000001'), 'Nowy', 'trigger: display_name from metadata');
select is((select display_name from public.profiles where id = 'f0000000-0000-0000-0000-000000000002'), 'bez.imienia', 'trigger: display_name fallback to email local part');

select * from finish();
rollback;
