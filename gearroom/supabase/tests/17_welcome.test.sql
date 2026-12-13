begin;
\set helpers_included 1
\ir _helpers.sql
select plan(33);

-- Private welcome flag: memberships.welcomed_at, readable and writable only through my_welcome_state() / mark_welcomed()
-- for the caller's own membership. Teammates cannot select the column; nobody can update it directly.

\set wsa '''11111111-1111-1111-1111-111111111111'''
\set mateusz '''a0000000-0000-0000-0000-000000000001'''
\set piotrek '''a0000000-0000-0000-0000-000000000002'''
\set albert '''a0000000-0000-0000-0000-000000000003'''
\set zosia '''d0000000-0000-0000-0000-000000000001'''

-- ===== schema =====
select has_column('public', 'memberships', 'welcomed_at', 'memberships.welcomed_at exists');
select col_type_is('public', 'memberships', 'welcomed_at', 'timestamp with time zone', 'welcomed_at is timestamptz');
select col_is_null('public', 'memberships', 'welcomed_at', 'welcomed_at is nullable');
select col_hasnt_default('public', 'memberships', 'welcomed_at', 'welcomed_at has no default (new memberships start unwelcomed)');

-- ===== seed / backfill: every existing membership is already welcomed =====
select is((select count(*)::int from public.memberships where welcomed_at is null), 0, 'seed memberships all have welcomed_at');

-- ===== grants: the column is hidden from SELECT and never writable =====
select is(has_column_privilege('authenticated', 'public.memberships', 'welcomed_at', 'select'), false, 'authenticated cannot select welcomed_at');
select is(has_column_privilege('authenticated', 'public.memberships', 'welcomed_at', 'update'), false, 'authenticated cannot update welcomed_at');
select is(has_column_privilege('anon', 'public.memberships', 'welcomed_at', 'select'), false, 'anon cannot select welcomed_at');
select is(has_table_privilege('authenticated', 'public.memberships', 'insert, update, delete'), false, 'authenticated has no write grant on memberships');
select is(has_column_privilege('authenticated', 'public.memberships', 'user_id', 'select')
      and has_column_privilege('authenticated', 'public.memberships', 'workspace_id', 'select')
      and has_column_privilege('authenticated', 'public.memberships', 'role', 'select')
      and has_column_privilege('authenticated', 'public.memberships', 'created_at', 'select'), true,
  'authenticated can select user_id, workspace_id, role, created_at');

-- ===== function hygiene =====
select is(has_function_privilege('anon', 'public.my_welcome_state()', 'execute'), false, 'anon cannot execute my_welcome_state');
select is(has_function_privilege('anon', 'public.mark_welcomed()', 'execute'), false, 'anon cannot execute mark_welcomed');
select is(has_function_privilege('authenticated', 'public.my_welcome_state()', 'execute'), true, 'authenticated can execute my_welcome_state');
select is(has_function_privilege('authenticated', 'public.mark_welcomed()', 'execute'), true, 'authenticated can execute mark_welcomed');
select is((select bool_and(prosecdef and proconfig @> array['search_path=""']) from pg_proc
            where oid in ('public.my_welcome_state()'::regprocedure, 'public.mark_welcomed()'::regprocedure)),
  true, 'both functions: security definer, search_path empty');

-- ===== as a member (Mateusz): reads of the granted columns work, welcomed_at does not =====
select tests.login_as('mateusz@studio-a.test');
select throws_ok($$ select welcomed_at from public.memberships $$, '42501', null, 'member: select welcomed_at → 42501');
select throws_ok($$ select * from public.memberships $$, '42501', null, 'member: select * → 42501 (column hidden)');
select is((select count(*)::int from (select user_id, workspace_id, role, created_at from public.memberships) m), 3,
  'member: select of the granted columns works (3 teammates)');
select is(public.my_welcome_state(), '{"ok": true, "welcomed": true}'::jsonb, 'seeded member is welcomed');
select throws_ok($$ update public.memberships set welcomed_at = null where user_id = auth.uid() $$, '42501', null,
  'member: direct update of welcomed_at → 42501');
select tests.logout();
select isnt((select welcomed_at from public.memberships where user_id = :mateusz), null, 'direct update changed nothing');

-- ===== anon =====
set local role anon;
select throws_ok($$ select public.my_welcome_state() $$, '42501', null, 'anon: my_welcome_state → 42501');
select throws_ok($$ select public.mark_welcomed() $$, '42501', null, 'anon: mark_welcomed → 42501');
reset role;

-- ===== person without a membership (Zosia) → NOT_MEMBER; then a new membership starts unwelcomed =====
savepoint s;
select tests.login_as('zosia@nowa.test');
select is(public.my_welcome_state(), '{"ok": false, "error": "NOT_MEMBER"}'::jsonb, 'no membership: my_welcome_state → NOT_MEMBER');
select is(public.mark_welcomed(), '{"ok": false, "error": "NOT_MEMBER"}'::jsonb, 'no membership: mark_welcomed → NOT_MEMBER');
select is((public.create_workspace('Studio Zosi'))->>'ok', 'true', 'Zosia creates a studio');
select is(public.my_welcome_state(), '{"ok": true, "welcomed": false}'::jsonb, 'new membership: welcomed false');
select is(public.mark_welcomed(), '{"ok": true}'::jsonb, 'mark_welcomed → ok');
select is(public.my_welcome_state(), '{"ok": true, "welcomed": true}'::jsonb, 'after mark_welcomed: welcomed true');
select tests.logout();
update public.memberships set welcomed_at = '2020-01-01' where user_id = :zosia;  -- make "now()" distinguishable
select tests.login_as('zosia@nowa.test');
select is(public.mark_welcomed(), '{"ok": true}'::jsonb, 'second mark_welcomed → ok');
select tests.logout();
select is((select welcomed_at from public.memberships where user_id = :zosia), '2020-01-01'::timestamptz,
  'second mark_welcomed keeps the first timestamp');
rollback to savepoint s;

-- ===== one person's mark_welcomed does not touch a teammate's flag =====
savepoint s;
update public.memberships set welcomed_at = null where user_id in (:piotrek, :albert);
select tests.login_as('piotrek@studio-a.test');
select is(public.mark_welcomed(), '{"ok": true}'::jsonb, 'Piotrek: mark_welcomed → ok');
select tests.logout();
select is((select array[welcomed_at is not null] from public.memberships where user_id = :piotrek)
       || (select array[welcomed_at is not null] from public.memberships where user_id = :albert),
  array[true, false], 'Piotrek welcomed, Albert (same studio) still not');
rollback to savepoint s;

select * from finish();
rollback;
