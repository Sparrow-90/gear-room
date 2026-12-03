begin;
\set helpers_included 1
\ir _helpers.sql
select plan(111);

-- Deterministic operation ids.
create function tests.op(n int) returns uuid language sql immutable as
  $$ select ('00000000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid $$;
grant execute on function tests.op(int) to authenticated;

\set a1 '''aaaaaaaa-0000-0000-0000-000000000001'''
\set a2 '''aaaaaaaa-0000-0000-0000-000000000002'''
\set a3 '''aaaaaaaa-0000-0000-0000-000000000003'''
\set b1 '''bbbbbbbb-0000-0000-0000-000000000001'''
\set wsa '''11111111-1111-1111-1111-111111111111'''

-- ===== port of rules.test.ts =====

-- checkout ustawia CHECKED_OUT i tworzy jedno aktywne wypożyczenie
savepoint s;
select tests.login_as('piotrek@studio-a.test');
select is((public.checkout_asset(:a1, tests.op(1)))->>'ok', 'true', 'checkout ok');
select tests.logout();
select is((select status from assets where id = :a1), 'CHECKED_OUT', 'checkout: CHECKED_OUT');
select is((select borrower_id from loans where asset_id = :a1 and returned_at is null), tests.uid('piotrek@studio-a.test'), 'checkout: borrower is caller');
select is((select last_slot_id from assets where id = :a1), null, 'checkout: last slot null');
select is((select version from assets where id = :a1), 2, 'checkout: version 2');
rollback to savepoint s;

-- drugi checkout tego samego urządzenia → NOT_AVAILABLE
savepoint s;
select tests.login_as('piotrek@studio-a.test');
select public.checkout_asset(:a1, tests.op(1));
select is((public.checkout_asset(:a1, tests.op(2)))->>'error', 'NOT_AVAILABLE', 'second checkout (other operation id): NOT_AVAILABLE');
select tests.logout();
select tests.login_as('albert@studio-a.test');
select is((public.checkout_asset(:a1, tests.op(3)))->>'error', 'NOT_AVAILABLE', 'Albert cannot take Piotrek''s asset');
select tests.logout();
-- direct insert of a second active loan breaks the partial unique index
select throws_ok(format($q$insert into public.loans (workspace_id, asset_id, borrower_id)
  values (%L, %L, %L)$q$, '11111111-1111-1111-1111-111111111111', 'aaaaaaaa-0000-0000-0000-000000000001', tests.uid('albert@studio-a.test')),
  '23505', null, 'second active loan violates unique index');
rollback to savepoint s;

-- nieznane urządzenie → UNKNOWN_ASSET
savepoint s;
select tests.login_as('piotrek@studio-a.test');
select is((public.checkout_asset('aaaaaaaa-0000-0000-0000-00000000ffff', tests.op(1)))->>'error', 'UNKNOWN_ASSET', 'unknown asset');
select tests.logout();
rollback to savepoint s;

-- ten sam operationId nie tworzy duplikatu
savepoint s;
select tests.login_as('piotrek@studio-a.test');
select public.checkout_asset(:a1, tests.op(1));
select is((public.checkout_asset(:a1, tests.op(1)))->>'duplicate', 'true', 'same operation id: duplicate');
select is((public.checkout_asset(:a1, tests.op(1)))->>'ok', 'true', 'duplicate is ok:true');
select tests.logout();
select is((select count(*)::int from loans where asset_id = :a1), 1, 'duplicate: one loan');
select is((select count(*)::int from activity_events where asset_id = :a1), 1, 'duplicate: one event');
rollback to savepoint s;

-- zwrot NEEDS_ATTENTION blokuje kolejne pobranie
savepoint s;
select tests.login_as('piotrek@studio-a.test');
select public.checkout_asset(:a1, tests.op(1));
select is((public.return_asset(:a1, 'NEEDS_ATTENTION', 'pęknięty uchwyt', null, tests.op(2)))->>'ok', 'true', 'return NEEDS_ATTENTION');
select tests.logout();
select is((select status from assets where id = :a1), 'NEEDS_ATTENTION', 'asset NEEDS_ATTENTION');
select is((select description from issues where asset_id = :a1 and status = 'OPEN'), 'pęknięty uchwyt', 'issue description from note');
select tests.login_as('mateusz@studio-a.test');
select is((public.checkout_asset(:a1, tests.op(3)))->>'error', 'OPEN_ISSUE', 'open issue blocks checkout');
select tests.logout();
rollback to savepoint s;

-- zwrot NEEDS_ATTENTION bez notatki używa domyślnego opisu (null, '', '   ')
savepoint s;
select tests.login_as('piotrek@studio-a.test');
select public.checkout_asset(:a1, tests.op(1));
select public.return_asset(:a1, 'NEEDS_ATTENTION', null, null, tests.op(2));
select tests.logout();
select is((select description from issues where asset_id = :a1), 'Zgłoszono przy zwrocie', 'default description (null note)');
rollback to savepoint s;
savepoint s;
select tests.login_as('piotrek@studio-a.test');
select public.checkout_asset(:a1, tests.op(1));
select public.return_asset(:a1, 'NEEDS_ATTENTION', '', null, tests.op(2));
select tests.logout();
select is((select description from issues where asset_id = :a1), 'Zgłoszono przy zwrocie', 'default description (empty note)');
rollback to savepoint s;
savepoint s;
select tests.login_as('piotrek@studio-a.test');
select public.checkout_asset(:a1, tests.op(1));
select public.return_asset(:a1, 'NEEDS_ATTENTION', '   ', null, tests.op(2));
select tests.logout();
select is((select description from issues where asset_id = :a1), 'Zgłoszono przy zwrocie', 'default description (blank note)');
rollback to savepoint s;

-- zwrot przycina notatkę
savepoint s;
select tests.login_as('piotrek@studio-a.test');
select public.checkout_asset(:a1, tests.op(1));
select public.return_asset(:a1, 'NEEDS_ATTENTION', '  luz  ', null, tests.op(2));
select tests.logout();
select is((select description from issues where asset_id = :a1), 'luz', 'note trimmed');
rollback to savepoint s;

-- zwrot NEEDS_ATTENTION przy istniejącym otwartym zgłoszeniu nie tworzy drugiego (R2), notatka trafia do payloadu
savepoint s;
select tests.login_as('piotrek@studio-a.test');
select public.checkout_asset(:a1, tests.op(1));
select public.report_issue(:a1, 'rysa', tests.op(2));
select public.return_asset(:a1, 'NEEDS_ATTENTION', 'jeszcze luz', null, tests.op(3));
select tests.logout();
select is((select count(*)::int from issues where asset_id = :a1), 1, 'R2: only one issue');
select is((select count(*)::int from issues where asset_id = :a1 and status = 'OPEN'), 1, 'R2: one open issue');
select is((select action from activity_events where operation_id = tests.op(3)::text), 'RETURN', 'R2: RETURN event');
select is((select payload->>'note' from activity_events where operation_id = tests.op(3)::text), 'jeszcze luz', 'R2: note in payload');
select is((select status from assets where id = :a1), 'NEEDS_ATTENTION', 'R2: NEEDS_ATTENTION');
rollback to savepoint s;

-- zwrot z pustą notatką przy otwartym zgłoszeniu nie zapisuje note w payloadzie
savepoint s;
select tests.login_as('piotrek@studio-a.test');
select public.checkout_asset(:a1, tests.op(1));
select public.report_issue(:a1, 'rysa', tests.op(2));
select public.return_asset(:a1, 'NEEDS_ATTENTION', '   ', null, tests.op(3));
select tests.logout();
select is((select payload ? 'note' from activity_events where operation_id = tests.op(3)::text), false, 'blank note: no note key');
rollback to savepoint s;

-- usterka w trakcie wypożyczenia + zwrot OK → NEEDS_ATTENTION
savepoint s;
select tests.login_as('piotrek@studio-a.test');
select public.checkout_asset(:a1, tests.op(1));
select public.report_issue(:a1, 'rysa', tests.op(2));
select is((select status from assets where id = :a1), 'CHECKED_OUT', 'issue during loan: still CHECKED_OUT');
select is((select count(*)::int from loans where asset_id = :a1 and returned_at is null), 1, 'issue during loan: loan active');
select public.return_asset(:a1, 'OK', null, null, tests.op(3));
select is((select status from assets where id = :a1), 'NEEDS_ATTENTION', 'return OK with open issue: NEEDS_ATTENTION');
select tests.logout();
rollback to savepoint s;

-- reportIssue na dostępnym urządzeniu → NEEDS_ATTENTION; drugie zgłoszenie → ISSUE_ALREADY_OPEN
savepoint s;
select tests.login_as('piotrek@studio-a.test');
select is((public.report_issue(:a2, 'szum', tests.op(1)))->>'ok', 'true', 'report issue');
select is((select status from assets where id = :a2), 'NEEDS_ATTENTION', 'report on available: NEEDS_ATTENTION');
select is((public.report_issue(:a2, 'x', tests.op(2)))->>'error', 'ISSUE_ALREADY_OPEN', 'second report: ISSUE_ALREADY_OPEN');
select tests.logout();
rollback to savepoint s;

-- członek nie zwraca cudzego sprzętu → NOT_BORROWER (Albert vs Piotrek); admin zwraca w imieniu członka
savepoint s;
select tests.login_as('piotrek@studio-a.test');
select public.checkout_asset(:a1, tests.op(1));
select tests.logout();
select tests.login_as('albert@studio-a.test');
select is((public.return_asset(:a1, 'OK', null, null, tests.op(2)))->>'error', 'NOT_BORROWER', 'NOT_BORROWER');
select tests.logout();
select tests.login_as('mateusz@studio-a.test');
select is((public.return_asset(:a1, 'OK', null, null, tests.op(3)))->>'ok', 'true', 'admin returns on behalf');
select tests.logout();
select is((select payload->>'onBehalfOf' from activity_events where operation_id = tests.op(3)::text), tests.uid('piotrek@studio-a.test')::text, 'onBehalfOf = borrower');
select is((select status from assets where id = :a1), 'AVAILABLE', 'admin return: AVAILABLE');
select is((select last_slot_id from assets where id = :a1), 'A-2-1', 'admin return: last slot is home');
select is((select count(*)::int from loans where asset_id = :a1 and returned_at is null), 0, 'admin return: loan closed');
select is((select return_slot_id from loans where asset_id = :a1), 'A-2-1', 'loan return_slot_id');
select is((select payload->>'slotId' from activity_events where operation_id = tests.op(3)::text), 'A-2-1', 'payload slotId');
select is((select payload->>'condition' from activity_events where operation_id = tests.op(3)::text), 'OK', 'payload condition');
rollback to savepoint s;

-- zwrot bez wypożyczenia → NO_ACTIVE_LOAN
savepoint s;
select tests.login_as('mateusz@studio-a.test');
select is((public.return_asset(:a1, 'OK', null, null, tests.op(1)))->>'error', 'NO_ACTIVE_LOAN', 'NO_ACTIVE_LOAN');
select is((public.return_asset('aaaaaaaa-0000-0000-0000-00000000ffff', 'OK', null, null, tests.op(2)))->>'error', 'UNKNOWN_ASSET', 'return unknown asset');
select is((public.return_asset(:a1, 'BROKEN', null, null, tests.op(3)))->>'error', 'INVALID_INPUT', 'bad condition');
select tests.logout();
rollback to savepoint s;

-- zwrot do innego slotu przez członka → SLOT_CHANGE_REQUIRES_ADMIN; przez admina ok
savepoint s;
select tests.login_as('piotrek@studio-a.test');
select public.checkout_asset(:a1, tests.op(1));
select is((public.return_asset(:a1, 'OK', null, 'A-3-1', tests.op(2)))->>'error', 'SLOT_CHANGE_REQUIRES_ADMIN', 'member: slot change needs admin');
select tests.logout();
select tests.login_as('mateusz@studio-a.test');
select is((public.return_asset(:a1, 'OK', null, 'A-3-1', tests.op(3)))->>'ok', 'true', 'admin: other slot ok');
select tests.logout();
select is((select last_slot_id from assets where id = :a1), 'A-3-1', 'last slot A-3-1');
rollback to savepoint s;

-- zwrot przez admina do zajętego slotu → SLOT_OCCUPIED, do nieistniejącego → UNKNOWN_SLOT (R3); członek do własnego home ok
savepoint s;
select tests.login_as('piotrek@studio-a.test');
select public.checkout_asset(:a1, tests.op(1));
select tests.logout();
select tests.login_as('mateusz@studio-a.test');
select is((public.return_asset(:a1, 'OK', null, 'A-2-2', tests.op(2)))->>'error', 'SLOT_OCCUPIED', 'SLOT_OCCUPIED');
select is((public.return_asset(:a1, 'OK', null, 'B-1-1', tests.op(3)))->>'error', 'UNKNOWN_SLOT', 'UNKNOWN_SLOT');
select is((public.return_asset(:a1, 'OK', null, 'A-4-1', tests.op(4)))->>'error', 'UNKNOWN_SLOT', 'slot existing only in Studio B: UNKNOWN_SLOT');
select tests.logout();
select tests.login_as('piotrek@studio-a.test');
select is((public.return_asset(:a1, 'OK', null, 'A-2-1', tests.op(5)))->>'ok', 'true', 'member returns to own home slot');
select tests.logout();
select is((select last_slot_id from assets where id = :a1), 'A-2-1', 'home slot used');
rollback to savepoint s;

-- resolveIssue przez członka → NOT_ADMIN; nieznane zgłoszenie → UNKNOWN_ISSUE
savepoint s;
select tests.login_as('piotrek@studio-a.test');
select (public.report_issue(:a1, 'x', tests.op(1)))->>'issue_id' as iid \gset
select is((public.resolve_issue(:'iid'::uuid, tests.op(2)))->>'error', 'NOT_ADMIN', 'member: NOT_ADMIN');
select tests.logout();
select tests.login_as('mateusz@studio-a.test');
select is((public.resolve_issue('eeeeeeee-0000-0000-0000-00000000ffff', tests.op(3)))->>'error', 'UNKNOWN_ISSUE', 'unknown issue');
select tests.logout();
rollback to savepoint s;

-- resolveIssue przy aktywnym wypożyczeniu → ACTIVE_LOAN
savepoint s;
select tests.login_as('piotrek@studio-a.test');
select public.checkout_asset(:a1, tests.op(1));
select (public.report_issue(:a1, 'x', tests.op(2)))->>'issue_id' as iid \gset
select tests.logout();
select tests.login_as('mateusz@studio-a.test');
select is((public.resolve_issue(:'iid'::uuid, tests.op(3)))->>'error', 'ACTIVE_LOAN', 'ACTIVE_LOAN');
select tests.logout();
rollback to savepoint s;

-- resolveIssue przywraca AVAILABLE i checkout znów działa
savepoint s;
select tests.login_as('piotrek@studio-a.test');
select (public.report_issue(:a1, 'x', tests.op(1)))->>'issue_id' as iid \gset
select tests.logout();
select tests.login_as('mateusz@studio-a.test');
select is((public.resolve_issue(:'iid'::uuid, tests.op(2)))->>'ok', 'true', 'resolve ok');
select tests.logout();
select is((select status from assets where id = :a1), 'AVAILABLE', 'resolve: AVAILABLE');
select is((select status from issues where id = :'iid'::uuid), 'RESOLVED', 'issue RESOLVED');
select isnt((select resolved_at from issues where id = :'iid'::uuid), null, 'resolved_at set');
select is((select version from assets where id = :a1), 3, 'version bumped twice');
select is((select action from activity_events where operation_id = tests.op(2)::text), 'ISSUE_RESOLVED', 'ISSUE_RESOLVED event');
select is((select payload->>'issueId' from activity_events where operation_id = tests.op(2)::text), :'iid', 'event payload issueId');
select tests.login_as('piotrek@studio-a.test');
select is((public.checkout_asset(:a1, tests.op(3)))->>'ok', 'true', 'checkout works again');
select tests.logout();
rollback to savepoint s;

-- zgłoszenie z pustym opisem dostaje domyślny opis
savepoint s;
select tests.login_as('piotrek@studio-a.test');
select public.report_issue(:a1, '', tests.op(1));
select public.report_issue(:a2, '  ', tests.op(2));
select tests.logout();
select is((select description from issues where asset_id = :a1), 'Zgłoszono usterkę', 'empty description: default');
select is((select description from issues where asset_id = :a2), 'Zgłoszono usterkę', 'blank description: default');
select is((select payload->>'description' from activity_events where operation_id = tests.op(1)::text), 'Zgłoszono usterkę', 'event has default description');
rollback to savepoint s;

-- ARCHIVED
savepoint s;
select tests.login_as('piotrek@studio-a.test');
select (public.report_issue(:a1, 'x', tests.op(1)))->>'issue_id' as iid \gset
select tests.logout();
-- archive GR-0001 as postgres: issue auto-resolved; GR-0002 archived without issue
update public.issues set status = 'RESOLVED', resolved_at = now() where id = :'iid'::uuid;
update public.assets set status = 'ARCHIVED', home_slot_id = null, last_slot_id = null where id in (:a1, :a2);
select tests.login_as('mateusz@studio-a.test');
select is((public.checkout_asset(:a1, tests.op(2)))->>'error', 'NOT_AVAILABLE', 'checkout archived: NOT_AVAILABLE');
select is((public.report_issue(:a1, 'x', tests.op(3)))->>'error', 'NOT_AVAILABLE', 'report archived: NOT_AVAILABLE');
select is((public.resolve_issue(:'iid'::uuid, tests.op(4)))->>'error', 'NOT_AVAILABLE', 'resolve on archived: NOT_AVAILABLE');
select tests.logout();
select tests.login_as('piotrek@studio-a.test');
select is((public.resolve_issue(:'iid'::uuid, tests.op(5)))->>'error', 'NOT_ADMIN', 'member on archived: NOT_ADMIN');
select tests.logout();
rollback to savepoint s;

-- resolveIssue już zamkniętego zgłoszenia aktywnego sprzętu → UNKNOWN_ISSUE (NOT_ADMIN najpierw)
savepoint s;
select tests.login_as('piotrek@studio-a.test');
select (public.report_issue(:a1, 'x', tests.op(1)))->>'issue_id' as iid \gset
select tests.logout();
select tests.login_as('mateusz@studio-a.test');
select public.resolve_issue(:'iid'::uuid, tests.op(2));
select is((public.resolve_issue(:'iid'::uuid, tests.op(3)))->>'error', 'UNKNOWN_ISSUE', 'already resolved: UNKNOWN_ISSUE');
select tests.logout();
select tests.login_as('piotrek@studio-a.test');
select is((public.resolve_issue(:'iid'::uuid, tests.op(4)))->>'error', 'NOT_ADMIN', 'already resolved, member: NOT_ADMIN first');
select tests.logout();
rollback to savepoint s;

-- ===== beyond rules.test.ts =====

-- Cross-workspace ids behave as non-existent
savepoint s;
select tests.login_as('piotrek@studio-a.test');
select (public.report_issue(:a2, 'x', tests.op(1)))->>'issue_id' as iid \gset
select tests.logout();
select tests.login_as('ania@studio-b.test');
select is((public.checkout_asset(:a1, tests.op(10)))->>'error', 'UNKNOWN_ASSET', 'Ania: checkout of Studio A asset');
select is((public.return_asset(:a1, 'OK', null, null, tests.op(11)))->>'error', 'UNKNOWN_ASSET', 'Ania: return of Studio A asset');
select is((public.report_issue(:a1, 'x', tests.op(12)))->>'error', 'UNKNOWN_ASSET', 'Ania: report on Studio A asset');
select is((public.resolve_issue(:'iid'::uuid, tests.op(13)))->>'error', 'UNKNOWN_ISSUE', 'Ania: resolve Studio A issue');
select tests.logout();
select is((select count(*)::int from loans where workspace_id = :wsa), 0, 'Studio A loans unchanged');
select is((select status from issues where id = :'iid'::uuid), 'OPEN', 'Studio A issue unchanged');
select is((select count(*)::int from activity_events where workspace_id = :wsa), 1, 'Studio A events unchanged (only the report)');
select is((select version from assets where id = :a1), 1, 'Studio A asset untouched');
rollback to savepoint s;

-- Same operation id is scoped per workspace
savepoint s;
select tests.login_as('piotrek@studio-a.test');
select public.checkout_asset(:a1, tests.op(1));
select tests.logout();
select tests.login_as('ania@studio-b.test');
select is((public.checkout_asset(:b1, tests.op(1)))->>'duplicate', null, 'operation id not shared across workspaces');
select is((public.checkout_asset(:b1, tests.op(1)))->>'duplicate', 'true', 'but duplicate inside own workspace');
select tests.logout();
rollback to savepoint s;

-- Removed member
savepoint s;
select tests.login_as('mateusz@studio-a.test');
select is((public.remove_member(tests.uid('albert@studio-a.test')))->>'ok', 'true', 'remove Albert');
select tests.logout();
select tests.login_as('albert@studio-a.test');
select is((public.checkout_asset(:a1, tests.op(1)))->>'error', 'NOT_MEMBER', 'removed: checkout');
select is((public.return_asset(:a1, 'OK', null, null, tests.op(2)))->>'error', 'NOT_MEMBER', 'removed: return');
select is((public.report_issue(:a1, 'x', tests.op(3)))->>'error', 'NOT_MEMBER', 'removed: report');
select is((public.resolve_issue('eeeeeeee-0000-0000-0000-00000000ffff', tests.op(4)))->>'error', 'NOT_MEMBER', 'removed: resolve');
select tests.logout();
-- NOT_MEMBER precedes duplicate check
select tests.login_as('zosia@nowa.test');
select is((public.checkout_asset(:a1, tests.op(5)))->>'error', 'NOT_MEMBER', 'no organisation: NOT_MEMBER');
select tests.logout();
rollback to savepoint s;

-- Fix round 1: slot lookup / occupancy are workspace-scoped (A-1-1 is free in Studio A, occupied in Studio B)
savepoint s;
select tests.login_as('piotrek@studio-a.test');
select public.checkout_asset(:a1, tests.op(1));
select tests.logout();
select tests.login_as('mateusz@studio-a.test');
select is((public.return_asset(:a1, 'OK', null, 'A-1-1', tests.op(2)))->>'ok', 'true', 'slot occupied only in Studio B is free in Studio A');
select tests.logout();
select is((select last_slot_id from assets where id = :a1), 'A-1-1', 'returned to A-1-1');
rollback to savepoint s;

-- Check order
savepoint s;
select tests.login_as('piotrek@studio-a.test');
select public.checkout_asset(:a1, tests.op(1));
select public.report_issue(:a1, 'x', tests.op(2));
select tests.logout();
select tests.login_as('mateusz@studio-a.test');
select is((public.checkout_asset(:a1, tests.op(3)))->>'error', 'OPEN_ISSUE', 'OPEN_ISSUE before NOT_AVAILABLE');
select tests.logout();
rollback to savepoint s;
savepoint s;
select tests.login_as('piotrek@studio-a.test');
select public.checkout_asset(:a1, tests.op(1));
select tests.logout();
select tests.login_as('albert@studio-a.test');
select is((public.return_asset(:a1, 'OK', null, 'A-3-1', tests.op(2)))->>'error', 'NOT_BORROWER', 'NOT_BORROWER before SLOT_CHANGE_REQUIRES_ADMIN');
select tests.logout();
select tests.login_as('piotrek@studio-a.test');
select is((public.return_asset(:a1, 'OK', null, 'Z-9-9', tests.op(3)))->>'error', 'SLOT_CHANGE_REQUIRES_ADMIN', 'SLOT_CHANGE_REQUIRES_ADMIN before UNKNOWN_SLOT');
select tests.logout();
rollback to savepoint s;

-- Whitespace like JS trim(): tabs and newlines
savepoint s;
select tests.login_as('piotrek@studio-a.test');
select public.checkout_asset(:a1, tests.op(1));
select public.return_asset(:a1, 'NEEDS_ATTENTION', E'\n\t ', null, tests.op(2));
select public.report_issue(:a2, E'\n\t', tests.op(3));
select tests.logout();
select is((select description from issues where asset_id = :a1), 'Zgłoszono przy zwrocie', 'tab/newline note: default');
select is((select description from issues where asset_id = :a2), 'Zgłoszono usterkę', 'tab/newline description: default');
rollback to savepoint s;

-- Duplicate operation id for return / report / resolve
savepoint s;
select tests.login_as('piotrek@studio-a.test');
select public.checkout_asset(:a1, tests.op(1));
select public.return_asset(:a1, 'OK', null, null, tests.op(2));
select is((public.return_asset(:a1, 'OK', null, null, tests.op(2)))->>'duplicate', 'true', 'return: duplicate');
select (public.report_issue(:a2, 'x', tests.op(3)))->>'issue_id' as iid \gset
select is((public.report_issue(:a2, 'x', tests.op(3)))->>'duplicate', 'true', 'report: duplicate');
select tests.logout();
select tests.login_as('mateusz@studio-a.test');
select public.resolve_issue(:'iid'::uuid, tests.op(4));
select is((public.resolve_issue(:'iid'::uuid, tests.op(4)))->>'duplicate', 'true', 'resolve: duplicate');
select tests.logout();
select is((select count(*)::int from activity_events where workspace_id = :wsa), 4, 'duplicates wrote no extra events');
rollback to savepoint s;

-- NOT_MEMBER for every function (no organisation)
select tests.login_as('zosia@nowa.test');
select is((public.return_asset(:a1, 'OK', null, null, tests.op(6)))->>'error', 'NOT_MEMBER', 'no org: return');
select is((public.report_issue(:a1, 'x', tests.op(7)))->>'error', 'NOT_MEMBER', 'no org: report');
select is((public.resolve_issue('eeeeeeee-0000-0000-0000-00000000ffff', tests.op(8)))->>'error', 'NOT_MEMBER', 'no org: resolve');
select tests.logout();

select is(has_function_privilege('anon', 'public.return_asset(uuid, text, text, text, uuid)', 'execute'), false, 'anon cannot return');
select is(has_function_privilege('anon', 'public.report_issue(uuid, text, uuid)', 'execute'), false, 'anon cannot report');
select is(has_function_privilege('anon', 'public.resolve_issue(uuid, uuid)', 'execute'), false, 'anon cannot resolve');
select is(has_function_privilege('authenticated', 'public.return_asset(uuid, text, text, text, uuid)', 'execute'), true, 'authenticated can return');
select is(has_function_privilege('authenticated', 'public.report_issue(uuid, text, uuid)', 'execute'), true, 'authenticated can report');
select is(has_function_privilege('authenticated', 'public.checkout_asset(uuid, uuid, text)', 'execute'), true, 'authenticated can checkout');

-- Privileges
select is(has_function_privilege('anon', 'public.checkout_asset(uuid, uuid, text)', 'execute'), false, 'anon cannot checkout');
select is(has_function_privilege('authenticated', 'public.resolve_issue(uuid, uuid)', 'execute'), true, 'authenticated can resolve');

select * from finish();
rollback;
