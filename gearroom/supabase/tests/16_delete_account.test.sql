begin;
\set helpers_included 1
\ir _helpers.sql
select plan(112);

-- Account deletion (GDPR): public.delete_account(p_confirm). Cases: A member, B sole admin, C sole person (studio goes),
-- D open loans, wrong confirmation, person without a studio, anon, other studios untouched.

-- The signal triggers are deferred to commit; fire them per statement so this (rolled back) test sees their effect.
set constraints all immediate;

\set wsa '''11111111-1111-1111-1111-111111111111'''
\set wsb '''22222222-2222-2222-2222-222222222222'''
\set wsc '''33333333-3333-3333-3333-333333333333'''
\set mateusz '''a0000000-0000-0000-0000-000000000001'''
\set piotrek '''a0000000-0000-0000-0000-000000000002'''
\set albert '''a0000000-0000-0000-0000-000000000003'''
\set ania '''b0000000-0000-0000-0000-000000000001'''
\set bartek '''c0000000-0000-0000-0000-000000000001'''
\set zosia '''d0000000-0000-0000-0000-000000000001'''

-- ===== schema: person columns of history rows are optional, on delete set null =====
select is((select count(*)::int from information_schema.columns
            where table_schema = 'public' and is_nullable = 'YES'
              and (table_name, column_name) in (('loans', 'borrower_id'), ('loans', 'note_updated_by'), ('issues', 'reporter_id'),
                  ('activity_events', 'actor_id'), ('invitations', 'invited_by'), ('invite_links', 'created_by'))), 6,
  'the six person columns are nullable');
select is((select count(*)::int from pg_constraint c
            where c.contype = 'f' and c.confrelid = 'public.profiles'::regclass and c.confdeltype = 'n'
              and c.conrelid in ('public.loans'::regclass, 'public.issues'::regclass, 'public.activity_events'::regclass,
                                 'public.invitations'::regclass, 'public.invite_links'::regclass)), 6,
  'their foreign keys to profiles are on delete set null');

-- ===== function hygiene =====
select is(has_function_privilege('anon', 'public.delete_account(text)', 'execute'), false, 'anon cannot execute delete_account');
select is(has_function_privilege('authenticated', 'public.delete_account(text)', 'execute'), true, 'authenticated can execute delete_account');
select is((select prosecdef and proconfig @> array['search_path=""'] from pg_proc where oid = 'public.delete_account(text)'::regprocedure),
  true, 'delete_account: security definer, search_path empty');

-- ===== data: Studio A history that mentions Piotrek, plus invitations to his e-mail =====
update public.memberships set created_at = '2019-01-01' where user_id = :mateusz;
update public.memberships set created_at = '2020-01-01' where user_id = :albert;
update public.memberships set created_at = '2021-01-01' where user_id = :piotrek;

insert into public.loans (id, workspace_id, asset_id, borrower_id, returned_at, return_slot_id, note, note_updated_at, note_updated_by) values
  ('cccccccc-0000-0000-0000-0000000000a1', :wsa, 'aaaaaaaa-0000-0000-0000-000000000001', :piotrek, now(), 'A-2-1', 'dla Kasi', now(), :piotrek),
  ('cccccccc-0000-0000-0000-0000000000a2', :wsa, 'aaaaaaaa-0000-0000-0000-000000000002', :albert, now(), 'A-2-2', 'notatka', now(), :piotrek);
insert into public.issues (id, workspace_id, asset_id, reporter_id, description, status, resolved_at) values
  ('dddddddd-0000-0000-0000-0000000000a1', :wsa, 'aaaaaaaa-0000-0000-0000-000000000003', :piotrek, 'Pęknięta obudowa', 'RESOLVED', now());
insert into public.activity_events (id, workspace_id, asset_id, actor_id, action, operation_id, payload) values
  ('eeeeeeee-0000-0000-0000-0000000000a1', :wsa, 'aaaaaaaa-0000-0000-0000-000000000001', :piotrek, 'CHECKOUT', 'del-op-1', null),
  ('eeeeeeee-0000-0000-0000-0000000000a2', :wsa, 'aaaaaaaa-0000-0000-0000-000000000001', :mateusz, 'RETURN', 'del-op-2',
     '{"onBehalfOf": "a0000000-0000-0000-0000-000000000002", "keep": 1}'),
  ('eeeeeeee-0000-0000-0000-0000000000a3', :wsa, 'aaaaaaaa-0000-0000-0000-000000000002', :mateusz, 'RETURN', 'del-op-3',
     '{"onBehalfOf": "a0000000-0000-0000-0000-000000000003"}');
insert into public.invitations (id, workspace_id, email, role, status, invited_by) values
  ('ffffffff-0000-0000-0000-0000000000a1', :wsa, 'new@x.test', 'member', 'pending', :piotrek),             -- sent BY Piotrek: stays
  ('ffffffff-0000-0000-0000-0000000000a2', :wsa, 'piotrek@studio-a.test', 'member', 'accepted', :mateusz),  -- TO Piotrek (accepted)
  ('ffffffff-0000-0000-0000-0000000000a3', :wsb, 'Piotrek@Studio-A.test', 'member', 'pending', :ania),     -- TO Piotrek, other studio, other case
  ('ffffffff-0000-0000-0000-0000000000a4', :wsc, 'piotrek@studio-a.test', 'admin', 'revoked', :bartek),    -- TO Piotrek, revoked
  ('ffffffff-0000-0000-0000-0000000000a5', :wsb, 'other@x.test', 'member', 'pending', :ania);              -- unrelated
insert into public.invite_links (id, workspace_id, token, created_by) values
  ('99999999-0000-0000-0000-0000000000a1', :wsa, 'tok-piotrek', :piotrek);

-- snapshots for "other studios untouched"
create temp table before_b as select
  (select count(*) from public.assets where workspace_id = :wsb) as assets,
  (select count(*) from public.memberships where workspace_id = :wsb) as members,
  (select count(*) from public.invitations where workspace_id = :wsb and email = 'other@x.test') as inv;
grant select on before_b to authenticated;

-- ===== case A: a regular member deletes the account (confirmation is trimmed) =====
savepoint s;
select seq as seq_a0 from public.realtime_signals where workspace_id = :wsa \gset
select tests.login_as('piotrek@studio-a.test');
select is(public.delete_account(' USUŃ '), '{"ok": true}'::jsonb, 'A: member + "USUŃ" → ok');
select tests.logout();
select is((select count(*)::int from auth.users where id = :piotrek), 0, 'A: auth user gone');
select is((select count(*)::int from auth.users where email = 'piotrek@studio-a.test'), 0, 'A: e-mail gone from auth.users');
select is((select count(*)::int from public.profiles where id = :piotrek or lower(email) = 'piotrek@studio-a.test'), 0, 'A: profile gone');
select is((select count(*)::int from public.memberships where user_id = :piotrek), 0, 'A: membership gone');
select is((select count(*)::int from public.invitations where lower(email) = 'piotrek@studio-a.test'), 0,
  'A: invitations to his e-mail gone (any studio, any status, any case)');
select is((select count(*)::int from public.invitations where id in ('ffffffff-0000-0000-0000-0000000000a1', 'ffffffff-0000-0000-0000-0000000000a5')), 2,
  'A: other invitations stay');
select is((select invited_by from public.invitations where id = 'ffffffff-0000-0000-0000-0000000000a1'), null, 'A: invitation he sent stays, invited_by null');
select is((select created_by from public.invite_links where id = '99999999-0000-0000-0000-0000000000a1'), null, 'A: invite link he made stays, created_by null');
select is((select token from public.invite_links where id = '99999999-0000-0000-0000-0000000000a1'), 'tok-piotrek', 'A: invite link still valid (token kept)');
select is((select borrower_id from public.loans where id = 'cccccccc-0000-0000-0000-0000000000a1'), null, 'A: loan borrower null');
select is((select note_updated_by from public.loans where id = 'cccccccc-0000-0000-0000-0000000000a1'), null, 'A: loan note_updated_by null');
select is((select note from public.loans where id = 'cccccccc-0000-0000-0000-0000000000a1'), 'dla Kasi', 'A: free-text loan note stays (user decision)');
select is((select note_updated_by from public.loans where id = 'cccccccc-0000-0000-0000-0000000000a2'), null, 'A: note_updated_by null on someone else''s loan');
select is((select borrower_id from public.loans where id = 'cccccccc-0000-0000-0000-0000000000a2'), :albert::uuid, 'A: other people''s loan person kept');
select is((select reporter_id from public.issues where id = 'dddddddd-0000-0000-0000-0000000000a1'), null, 'A: issue reporter null');
select is((select description from public.issues where id = 'dddddddd-0000-0000-0000-0000000000a1'), 'Pęknięta obudowa', 'A: issue description stays');
select is((select actor_id from public.activity_events where id = 'eeeeeeee-0000-0000-0000-0000000000a1'), null, 'A: event actor null');
select is((select payload from public.activity_events where id = 'eeeeeeee-0000-0000-0000-0000000000a2'), '{"keep": 1}'::jsonb,
  'A: payload onBehalfOf of the deleted person removed, other keys kept');
select is((select payload from public.activity_events where id = 'eeeeeeee-0000-0000-0000-0000000000a3'), '{"onBehalfOf": "a0000000-0000-0000-0000-000000000003"}'::jsonb,
  'A: payload onBehalfOf of someone else untouched');
select is((select actor_id from public.activity_events where id = 'eeeeeeee-0000-0000-0000-0000000000a2'), :mateusz::uuid, 'A: other actors kept');
select is((select count(*)::int from public.workspaces where id = :wsa), 1, 'A: studio stays');
select is((select count(*)::int from public.assets where workspace_id = :wsa), 3, 'A: gear stays');
select is((select count(*)::int from public.memberships where workspace_id = :wsa), 2, 'A: two members left');
select is((select role from public.memberships where user_id = :mateusz), 'admin', 'A: admin unchanged');
select is((select role from public.memberships where user_id = :albert), 'member', 'A: no promotion when an admin remains');
select isnt((select seq from public.realtime_signals where workspace_id = :wsa), :seq_a0::bigint, 'A: realtime signal of the studio bumped');
select is((select row(assets, members, inv) from before_b),
  (select row((select count(*) from public.assets where workspace_id = :wsb),
              (select count(*) from public.memberships where workspace_id = :wsb),
              (select count(*) from public.invitations where workspace_id = :wsb and email = 'other@x.test'))),
  'A: Studio B untouched');
select is((select count(*)::int from public.workspaces), 3, 'A: all three studios exist');
rollback to savepoint s;

-- ===== wrong confirmation: nothing changes =====
savepoint s;
select tests.login_as('piotrek@studio-a.test');
select is(public.delete_account('usuń'), '{"ok": false, "error": "CONFIRM_MISMATCH"}'::jsonb, 'wrong case → CONFIRM_MISMATCH');
select is(public.delete_account('USUN'), '{"ok": false, "error": "CONFIRM_MISMATCH"}'::jsonb, 'no diacritic → CONFIRM_MISMATCH');
select is(public.delete_account(''), '{"ok": false, "error": "CONFIRM_MISMATCH"}'::jsonb, 'empty → CONFIRM_MISMATCH');
select is(public.delete_account(null), '{"ok": false, "error": "CONFIRM_MISMATCH"}'::jsonb, 'null → CONFIRM_MISMATCH');
select is(public.delete_account('Studio A'), '{"ok": false, "error": "CONFIRM_MISMATCH"}'::jsonb, 'member typing the studio name → CONFIRM_MISMATCH');
select tests.logout();
select is((select count(*)::int from auth.users where id = :piotrek), 1, 'mismatch: user still exists');
select is((select count(*)::int from public.profiles where id = :piotrek), 1, 'mismatch: profile still exists');
select is((select count(*)::int from public.memberships where user_id = :piotrek), 1, 'mismatch: membership still exists');
select is((select borrower_id from public.loans where id = 'cccccccc-0000-0000-0000-0000000000a1'), :piotrek::uuid, 'mismatch: history untouched');
select is((select count(*)::int from public.invitations where lower(email) = 'piotrek@studio-a.test'), 3, 'mismatch: invitations to him untouched');
select is((select payload from public.activity_events where id = 'eeeeeeee-0000-0000-0000-0000000000a2'),
  '{"onBehalfOf": "a0000000-0000-0000-0000-000000000002", "keep": 1}'::jsonb, 'mismatch: payload untouched');
rollback to savepoint s;

-- ===== case B: the only admin leaves, others stay → longest-standing member becomes admin =====
savepoint s;
select seq as seq_a0 from public.realtime_signals where workspace_id = :wsa \gset
select tests.login_as('mateusz@studio-a.test');
select is(public.delete_account('USUŃ'), '{"ok": true}'::jsonb, 'B: sole admin + "USUŃ" → ok');
select tests.logout();
select is((select role from public.memberships where user_id = :albert), 'admin', 'B: Albert (earliest created_at) is admin');
select is((select role from public.memberships where user_id = :piotrek), 'member', 'B: Piotrek stays member');
select is((select count(*)::int from public.memberships where workspace_id = :wsa and role = 'admin'), 1, 'B: exactly one admin');
select is((select count(*)::int from public.workspaces where id = :wsa), 1, 'B: studio stays');
select is((select count(*)::int from public.assets where workspace_id = :wsa), 3, 'B: gear stays');
select is((select count(*)::int from auth.users where id = :mateusz), 0, 'B: account gone');
select is((select actor_id from public.activity_events where id = 'eeeeeeee-0000-0000-0000-0000000000a2'), null, 'B: his events anonymised');
select isnt((select seq from public.realtime_signals where workspace_id = :wsa), :seq_a0::bigint, 'B: realtime signal of the studio bumped');
rollback to savepoint s;

-- B with a tie on created_at: smallest user_id wins
savepoint s;
update public.memberships set created_at = '2020-01-01' where user_id in (:albert, :piotrek);
select tests.login_as('mateusz@studio-a.test');
select is(public.delete_account('USUŃ'), '{"ok": true}'::jsonb, 'B tie: ok');
select tests.logout();
select is((select role from public.memberships where user_id = :piotrek), 'admin', 'B tie: smallest user_id (Piotrek) promoted');
select is((select role from public.memberships where user_id = :albert), 'member', 'B tie: the other stays member');
rollback to savepoint s;

-- B with two admins: no promotion
savepoint s;
update public.memberships set role = 'admin' where user_id = :piotrek;
select tests.login_as('mateusz@studio-a.test');
select is(public.delete_account('USUŃ'), '{"ok": true}'::jsonb, 'B2: one of two admins leaves → ok');
select tests.logout();
select is((select role from public.memberships where user_id = :albert), 'member', 'B2: no promotion while an admin remains');
select is((select count(*)::int from public.memberships where workspace_id = :wsa and role = 'admin'), 1, 'B2: Piotrek is the admin');
rollback to savepoint s;

-- B with a member who is the sole admin of ... a plain member leaving never promotes
savepoint s;
select tests.login_as('albert@studio-a.test');
select is(public.delete_account('USUŃ'), '{"ok": true}'::jsonb, 'B3: member leaves → ok');
select tests.logout();
select is((select role from public.memberships where user_id = :piotrek), 'member', 'B3: nobody promoted');
rollback to savepoint s;

-- ===== case C: the only person → the studio is deleted with everything in it =====
-- Studio "Bartek": room, fixture, slots, gear exist in the seed; add returned loan, resolved issue, events, invitations, link.
insert into public.loans (id, workspace_id, asset_id, borrower_id, returned_at, return_slot_id) values
  ('cccccccc-0000-0000-0000-0000000000c1', :wsc, 'cccccccc-0000-0000-0000-000000000001', :bartek, now(), 'A-1-1');
insert into public.issues (id, workspace_id, asset_id, reporter_id, description) values
  ('dddddddd-0000-0000-0000-0000000000c1', :wsc, 'cccccccc-0000-0000-0000-000000000001', :bartek, 'Otwarta usterka');
insert into public.activity_events (id, workspace_id, asset_id, actor_id, action, operation_id) values
  ('eeeeeeee-0000-0000-0000-0000000000c1', :wsc, 'cccccccc-0000-0000-0000-000000000001', :bartek, 'RETURN', 'del-op-c1'),
  ('eeeeeeee-0000-0000-0000-0000000000c2', :wsc, null, :bartek, 'LAYOUT_SAVED', 'del-op-c2');
insert into public.invitations (workspace_id, email, invited_by) values (:wsc, 'someone@x.test', :bartek);
insert into public.invite_links (workspace_id, token, created_by) values (:wsc, 'tok-bartek', :bartek);

savepoint s;
create temp table before_ab as select
  (select count(*) from public.assets where workspace_id in (:wsa, :wsb)) as assets,
  (select count(*) from public.loans where workspace_id in (:wsa, :wsb)) as loans,
  (select count(*) from public.issues where workspace_id in (:wsa, :wsb)) as issues,
  (select count(*) from public.activity_events where workspace_id in (:wsa, :wsb)) as events,
  (select count(*) from public.memberships where workspace_id in (:wsa, :wsb)) as members,
  (select count(*) from public.invitations where workspace_id in (:wsa, :wsb)) as invs,
  (select count(*) from public.fixtures where workspace_id in (:wsa, :wsb)) as fixtures,
  (select count(*) from public.slots where workspace_id in (:wsa, :wsb)) as slots,
  (select count(*) from public.rooms where workspace_id in (:wsa, :wsb)) as rooms;
select tests.login_as('bartek@bartek.test');
select is(public.delete_account('USUŃ'), '{"ok": false, "error": "CONFIRM_MISMATCH"}'::jsonb, 'C: sole person typing "USUŃ" → CONFIRM_MISMATCH (needs the studio name)');
select is(public.delete_account('bartek'), '{"ok": false, "error": "CONFIRM_MISMATCH"}'::jsonb, 'C: studio name is case sensitive');
select is(public.delete_account('Studio A'), '{"ok": false, "error": "CONFIRM_MISMATCH"}'::jsonb, 'C: another studio''s name → CONFIRM_MISMATCH');
select tests.logout();
select is((select count(*)::int from public.workspaces where id = :wsc), 1, 'C mismatch: studio stays');
select is((select count(*)::int from public.loans where workspace_id = :wsc), 1, 'C mismatch: loans stay');
select is((select count(*)::int from auth.users where id = :bartek), 1, 'C mismatch: user stays');
select tests.login_as('bartek@bartek.test');
select is(public.delete_account(' Bartek '), '{"ok": true, "workspaceDeleted": true}'::jsonb, 'C: studio name (trimmed) → ok, workspaceDeleted');
select tests.logout();
select is((select count(*)::int from public.workspaces where id = :wsc), 0, 'C: studio gone');
select is((select count(*)::int from public.rooms where workspace_id = :wsc), 0, 'C: room gone');
select is((select count(*)::int from public.fixtures where workspace_id = :wsc), 0, 'C: fixtures gone');
select is((select count(*)::int from public.slots where workspace_id = :wsc), 0, 'C: slots gone');
select is((select count(*)::int from public.assets where workspace_id = :wsc), 0, 'C: gear gone');
select is((select count(*)::int from public.loans where workspace_id = :wsc), 0, 'C: loans gone');
select is((select count(*)::int from public.issues where workspace_id = :wsc), 0, 'C: issues gone');
select is((select count(*)::int from public.activity_events where workspace_id = :wsc), 0, 'C: activity events gone');
select is((select count(*)::int from public.invitations where workspace_id = :wsc), 0, 'C: invitations gone');
select is((select count(*)::int from public.invite_links where workspace_id = :wsc), 0, 'C: invite links gone');
select is((select count(*)::int from public.memberships where workspace_id = :wsc), 0, 'C: memberships gone');
select is((select count(*)::int from public.realtime_signals where workspace_id = :wsc), 0, 'C: signal row went with the studio');
select is((select count(*)::int from auth.users where id = :bartek), 0, 'C: account gone');
select is((select count(*)::int from public.profiles where id = :bartek), 0, 'C: profile gone');
select is((select count(*)::int from public.invitations where lower(email) = 'piotrek@studio-a.test'), 2,
  'C: invitations to others stay (studio C one went with the studio)');
select is((select row(assets, loans, issues, events, members, invs, fixtures, slots, rooms) from before_ab),
  (select row((select count(*) from public.assets where workspace_id in (:wsa, :wsb)),
              (select count(*) from public.loans where workspace_id in (:wsa, :wsb)),
              (select count(*) from public.issues where workspace_id in (:wsa, :wsb)),
              (select count(*) from public.activity_events where workspace_id in (:wsa, :wsb)),
              (select count(*) from public.memberships where workspace_id in (:wsa, :wsb)),
              (select count(*) from public.invitations where workspace_id in (:wsa, :wsb)),
              (select count(*) from public.fixtures where workspace_id in (:wsa, :wsb)),
              (select count(*) from public.slots where workspace_id in (:wsa, :wsb)),
              (select count(*) from public.rooms where workspace_id in (:wsa, :wsb)))),
  'C: Studios A and B untouched');
rollback to savepoint s;

-- ===== case D: open loans block the deletion (before anything else, also before the confirmation check) =====
savepoint s;
update public.assets set status = 'CHECKED_OUT' where id = 'aaaaaaaa-0000-0000-0000-000000000001';
insert into public.loans (id, workspace_id, asset_id, borrower_id) values
  ('cccccccc-0000-0000-0000-0000000000d1', :wsa, 'aaaaaaaa-0000-0000-0000-000000000001', :piotrek);
select tests.login_as('piotrek@studio-a.test');
select is(public.delete_account('USUŃ'), '{"ok": false, "error": "HAS_LOANS"}'::jsonb, 'D: open loan → HAS_LOANS');
select is(public.delete_account('zły tekst'), '{"ok": false, "error": "HAS_LOANS"}'::jsonb, 'D: HAS_LOANS comes before CONFIRM_MISMATCH');
select tests.logout();
select is((select count(*)::int from auth.users where id = :piotrek), 1, 'D: user stays');
select is((select count(*)::int from public.memberships where user_id = :piotrek), 1, 'D: membership stays');
select is((select count(*)::int from public.invitations where lower(email) = 'piotrek@studio-a.test'), 3, 'D: invitations to him stay');
select is((select borrower_id from public.loans where id = 'cccccccc-0000-0000-0000-0000000000d1'), :piotrek::uuid, 'D: loan untouched');
select is((select payload from public.activity_events where id = 'eeeeeeee-0000-0000-0000-0000000000a2'),
  '{"onBehalfOf": "a0000000-0000-0000-0000-000000000002", "keep": 1}'::jsonb, 'D: payload untouched');
rollback to savepoint s;

-- D for a sole person: the studio stays
savepoint s;
insert into public.loans (id, workspace_id, asset_id, borrower_id) values
  ('cccccccc-0000-0000-0000-0000000000d2', :wsc, 'cccccccc-0000-0000-0000-000000000001', :bartek);
select tests.login_as('bartek@bartek.test');
select is(public.delete_account('Bartek'), '{"ok": false, "error": "HAS_LOANS"}'::jsonb, 'D: sole person with an open loan → HAS_LOANS');
select tests.logout();
select is((select count(*)::int from public.workspaces where id = :wsc), 1, 'D: studio stays');
rollback to savepoint s;

-- a returned loan does not block
savepoint s;
select tests.login_as('piotrek@studio-a.test');
select is(public.delete_account('USUŃ'), '{"ok": true}'::jsonb, 'returned loans do not block');
select tests.logout();
rollback to savepoint s;

-- ===== a person without a studio =====
savepoint s;
select tests.login_as('zosia@nowa.test');
select is(public.delete_account('Studio A'), '{"ok": false, "error": "CONFIRM_MISMATCH"}'::jsonb, 'no studio: needs "USUŃ"');
select is(public.delete_account('USUŃ'), '{"ok": true}'::jsonb, 'no studio: "USUŃ" → ok');
select tests.logout();
select is((select count(*)::int from auth.users where id = :zosia), 0, 'no studio: account gone');
select is((select count(*)::int from public.profiles where id = :zosia), 0, 'no studio: profile gone');
select is((select count(*)::int from public.workspaces), 3, 'no studio: studios untouched');
rollback to savepoint s;

-- ===== e-mail changed: invitations match auth.users.email, not the stale profiles.email =====
savepoint s;
update auth.users set email = 'albert-new@studio-a.test' where id = :albert;
insert into public.invitations (id, workspace_id, email, invited_by) values
  ('ffffffff-0000-0000-0000-0000000000e1', :wsb, 'albert@studio-a.test', :ania),      -- old address, now someone else's
  ('ffffffff-0000-0000-0000-0000000000e2', :wsc, 'albert-new@studio-a.test', :bartek); -- his real address
select tests.login_as('albert-new@studio-a.test');
select is(public.delete_account('USUŃ'), '{"ok": true}'::jsonb, 'email change: ok');
select tests.logout();
select is((select count(*)::int from public.invitations where id = 'ffffffff-0000-0000-0000-0000000000e1'), 1,
  'email change: invitation to the old address (now another person) stays');
select is((select count(*)::int from public.invitations where id = 'ffffffff-0000-0000-0000-0000000000e2'), 0,
  'email change: invitation to his real address is deleted');
rollback to savepoint s;

-- ===== no session =====
savepoint s;
select tests.logout();
set local role authenticated;
select is(public.delete_account('USUŃ'), '{"ok": false, "error": "NOT_AUTHENTICATED"}'::jsonb, 'no auth.uid() → NOT_AUTHENTICATED');
reset role;
rollback to savepoint s;

-- anon cannot call it at all
savepoint s;
set local role anon;
select throws_ok($$ select public.delete_account('USUŃ') $$, '42501', null, 'anon: permission denied');
reset role;
rollback to savepoint s;

-- a loan with no borrower (account deleted) is not a free-for-all: the guard is NULL-safe
savepoint s;
insert into public.loans (id, workspace_id, asset_id, borrower_id, note) values
  ('cccccccc-0000-0000-0000-0000000000a9', :wsa, 'aaaaaaaa-0000-0000-0000-000000000003', null, 'osierocona');
select tests.login_as('albert@studio-a.test');
select is((public.return_asset('aaaaaaaa-0000-0000-0000-000000000003', 'OK', null, null, '00000000-0000-0000-0000-000000000901'::uuid))->>'error', 'NOT_BORROWER',
  'NULL borrower: a member cannot return the asset');
select is((public.set_loan_note('aaaaaaaa-0000-0000-0000-000000000003', 'moja', '00000000-0000-0000-0000-000000000902'::uuid))->>'error', 'NOT_BORROWER',
  'NULL borrower: a member cannot change the note');
select tests.logout();
select is((select note from public.loans where id = 'cccccccc-0000-0000-0000-0000000000a9'), 'osierocona', 'NULL borrower: note unchanged');
select tests.login_as('mateusz@studio-a.test');
select is((public.set_loan_note('aaaaaaaa-0000-0000-0000-000000000003', 'admin', '00000000-0000-0000-0000-000000000903'::uuid))->>'ok', 'true',
  'NULL borrower: an admin can change the note');
select is((public.return_asset('aaaaaaaa-0000-0000-0000-000000000003', 'OK', null, null, '00000000-0000-0000-0000-000000000904'::uuid))->>'ok', 'true',
  'NULL borrower: an admin can return the asset');
select tests.logout();
select isnt((select returned_at from public.loans where id = 'cccccccc-0000-0000-0000-0000000000a9'), null, 'NULL borrower: loan returned');
select is((select (payload -> 'onBehalfOf') = 'null'::jsonb from public.activity_events where operation_id = '00000000-0000-0000-0000-000000000904'), true,
  'NULL borrower: the admin return event records onBehalfOf null');
rollback to savepoint s;

select * from finish();
rollback;
