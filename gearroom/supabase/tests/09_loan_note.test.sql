begin;
\set helpers_included 1
\ir _helpers.sql
select plan(85);

-- Deterministic operation ids.
create function tests.op(n int) returns uuid language sql immutable as
  $$ select ('00000000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid $$;
grant execute on function tests.op(int) to authenticated;

\set a1 '''aaaaaaaa-0000-0000-0000-000000000001'''
\set b1 '''bbbbbbbb-0000-0000-0000-000000000001'''

-- ===== schema =====
select has_column('public', 'loans', 'note', 'loans.note');
select has_column('public', 'loans', 'note_updated_at', 'loans.note_updated_at');
select has_column('public', 'loans', 'note_updated_by', 'loans.note_updated_by');
select fk_ok('public', 'loans', 'note_updated_by', 'public', 'profiles', 'id', 'note_updated_by references profiles');
select has_function('public', 'checkout_asset', array['uuid', 'uuid', 'text'], 'checkout_asset(uuid, uuid, text)');
select hasnt_function('public', 'checkout_asset', array['uuid', 'uuid'], 'old checkout_asset(uuid, uuid) dropped');
select has_function('public', 'set_loan_note', array['uuid', 'text', 'uuid'], 'set_loan_note(uuid, text, uuid)');

-- ===== checkout_asset: note =====

-- bez notatki (stare wywołanie 2-arg): note i note_updated_* puste, payload bez klucza note
savepoint s;
select tests.login_as('piotrek@studio-a.test');
select is((public.checkout_asset(:a1, tests.op(1)))->>'ok', 'true', 'checkout without note (2-arg call) ok');
select tests.logout();
select is((select note from loans where asset_id = :a1 and returned_at is null), null, 'no note: note null');
select is((select note_updated_at from loans where asset_id = :a1 and returned_at is null), null, 'no note: note_updated_at null');
select is((select note_updated_by from loans where asset_id = :a1 and returned_at is null), null, 'no note: note_updated_by null');
select is((select coalesce(payload ? 'note', false) from activity_events where operation_id = tests.op(1)::text), false,
  'no note: CHECKOUT payload has no note key');
rollback to savepoint s;

-- explicit null note
savepoint s;
select tests.login_as('piotrek@studio-a.test');
select is((public.checkout_asset(:a1, tests.op(1), null))->>'ok', 'true', 'checkout with null note ok');
select tests.logout();
select is((select note from loans where asset_id = :a1 and returned_at is null), null, 'null note: note null');
select is((select coalesce(payload ? 'note', false) from activity_events where operation_id = tests.op(1)::text), false,
  'null note: payload has no note key');
rollback to savepoint s;

-- notatka z obciętymi spacjami
savepoint s;
select tests.login_as('piotrek@studio-a.test');
select is((public.checkout_asset(:a1, tests.op(1), '  Dla Kasi  '))->>'ok', 'true', 'checkout with note ok');
select tests.logout();
select is((select note from loans where asset_id = :a1 and returned_at is null), 'Dla Kasi', 'note trimmed');
select is((select note_updated_by from loans where asset_id = :a1 and returned_at is null), tests.uid('piotrek@studio-a.test'),
  'note_updated_by = borrower');
select isnt((select note_updated_at from loans where asset_id = :a1 and returned_at is null), null, 'note_updated_at set');
select is((select payload from activity_events where operation_id = tests.op(1)::text), '{"note":"Dla Kasi"}'::jsonb,
  'CHECKOUT payload {note}');
rollback to savepoint s;

-- notatka złożona tylko z U+3000 (nie-ASCII spacja) zostaje tekstem (jak w demo)
savepoint s;
select tests.login_as('piotrek@studio-a.test');
select is((public.checkout_asset(:a1, tests.op(1), E'\u3000'))->>'ok', 'true', 'checkout with U+3000-only note ok');
select tests.logout();
select is((select note from loans where asset_id = :a1 and returned_at is null), E'\u3000', 'U+3000-only note is kept as text');
rollback to savepoint s;

-- same spacje → brak notatki
savepoint s;
select tests.login_as('piotrek@studio-a.test');
select is((public.checkout_asset(:a1, tests.op(1), '   '))->>'ok', 'true', 'checkout with blank note ok');
select tests.logout();
select is((select note from loans where asset_id = :a1 and returned_at is null), null, 'blank note: note null');
select is((select note_updated_by from loans where asset_id = :a1 and returned_at is null), null, 'blank note: note_updated_by null');
select is((select coalesce(payload ? 'note', false) from activity_events where operation_id = tests.op(1)::text), false,
  'blank note: payload has no note key');
rollback to savepoint s;

-- 200 znaków (z ł i emoji, liczone jako punkty kodowe) → ok
savepoint s;
select tests.login_as('piotrek@studio-a.test');
select is((public.checkout_asset(:a1, tests.op(1), repeat('ł', 199) || '🎧'))->>'ok', 'true', 'note of 200 code points ok');
select tests.logout();
select is((select char_length(note) from loans where asset_id = :a1 and returned_at is null), 200, '200-char note stored');
rollback to savepoint s;

-- 201 znaków → INVALID_INPUT, brak wypożyczenia
savepoint s;
select tests.login_as('piotrek@studio-a.test');
select is((public.checkout_asset(:a1, tests.op(1), repeat('ł', 200) || '🎧'))->>'error', 'INVALID_INPUT', 'note of 201 code points: INVALID_INPUT');
-- 201 characters after trimming only counts the trimmed text
select is((public.checkout_asset(:a1, tests.op(2), '   ' || repeat('x', 200) || '   '))->>'ok', 'true', 'length counted after trim');
select tests.logout();
select is((select count(*)::int from loans where asset_id = :a1), 1, 'INVALID_INPUT created no loan');
select is((select count(*)::int from activity_events where operation_id = tests.op(1)::text), 0, 'INVALID_INPUT created no event');
rollback to savepoint s;

-- duplicate checkout with a note keeps the first note
savepoint s;
select tests.login_as('piotrek@studio-a.test');
select public.checkout_asset(:a1, tests.op(1), 'pierwsza');
select is((public.checkout_asset(:a1, tests.op(1), 'druga'))->>'duplicate', 'true', 'checkout duplicate with note');
select tests.logout();
select is((select note from loans where asset_id = :a1 and returned_at is null), 'pierwsza', 'duplicate does not change note');
rollback to savepoint s;

-- ===== set_loan_note =====

-- pobierający zmienia notatkę: zdarzenie z before/after, aktor = pobierający
savepoint s;
select tests.login_as('piotrek@studio-a.test');
select public.checkout_asset(:a1, tests.op(1), 'Dla Kasi');
select is(public.set_loan_note(:a1, '  Dla Kasi, do piątku  ', tests.op(2)), '{"ok":true}'::jsonb, 'borrower edits note');
select tests.logout();
select is((select note from loans where asset_id = :a1 and returned_at is null), 'Dla Kasi, do piątku', 'note updated and trimmed');
select is((select note_updated_by from loans where asset_id = :a1 and returned_at is null), tests.uid('piotrek@studio-a.test'),
  'note_updated_by = borrower');
select is((select action from activity_events where operation_id = tests.op(2)::text), 'LOAN_NOTE_UPDATED', 'event LOAN_NOTE_UPDATED');
select is((select actor_id from activity_events where operation_id = tests.op(2)::text), tests.uid('piotrek@studio-a.test'),
  'event actor = borrower');
select is((select asset_id from activity_events where operation_id = tests.op(2)::text), :a1::uuid, 'event asset_id');
select is((select payload from activity_events where operation_id = tests.op(2)::text),
  jsonb_build_object('loanId', (select id from loans where asset_id = :a1 and returned_at is null),
                     'before', 'Dla Kasi', 'after', 'Dla Kasi, do piątku'),
  'event payload {loanId, before, after}');
rollback to savepoint s;

-- pierwsza notatka po pobraniu bez notatki: before = JSON null
savepoint s;
select tests.login_as('piotrek@studio-a.test');
select public.checkout_asset(:a1, tests.op(1));
select is(public.set_loan_note(:a1, 'Nowa', tests.op(2))->>'ok', 'true', 'add note after checkout without note');
select tests.logout();
select is((select payload->'before' from activity_events where operation_id = tests.op(2)::text), 'null'::jsonb, 'before is JSON null');
select is((select payload ? 'before' from activity_events where operation_id = tests.op(2)::text), true, 'before key present');
select is((select payload->>'after' from activity_events where operation_id = tests.op(2)::text), 'Nowa', 'after = new note');
rollback to savepoint s;

-- set_loan_note: notatka tylko z U+3000 zostaje tekstem
savepoint s;
select tests.login_as('piotrek@studio-a.test');
select public.checkout_asset(:a1, tests.op(1));
select is(public.set_loan_note(:a1, E'\u3000', tests.op(2))->>'ok', 'true', 'U+3000-only note accepted');
select tests.logout();
select is((select note from loans where asset_id = :a1 and returned_at is null), E'\u3000', 'set_loan_note: U+3000-only note kept as text');
rollback to savepoint s;

-- admin na cudzym wypożyczeniu
savepoint s;
select tests.login_as('piotrek@studio-a.test');
select public.checkout_asset(:a1, tests.op(1), 'Dla Kasi');
select tests.logout();
select tests.login_as('mateusz@studio-a.test');
select is(public.set_loan_note(:a1, 'Poprawione przez admina', tests.op(2))->>'ok', 'true', 'admin edits someone else''s note');
select tests.logout();
select is((select note from loans where asset_id = :a1 and returned_at is null), 'Poprawione przez admina', 'admin: note updated');
select is((select note_updated_by from loans where asset_id = :a1 and returned_at is null), tests.uid('mateusz@studio-a.test'),
  'admin: note_updated_by = admin');
select is((select borrower_id from loans where asset_id = :a1 and returned_at is null), tests.uid('piotrek@studio-a.test'),
  'admin: borrower unchanged');
select is((select actor_id from activity_events where operation_id = tests.op(2)::text), tests.uid('mateusz@studio-a.test'),
  'admin: event actor = admin');
rollback to savepoint s;

-- inny członek → NOT_BORROWER
savepoint s;
select tests.login_as('piotrek@studio-a.test');
select public.checkout_asset(:a1, tests.op(1), 'Dla Kasi');
select tests.logout();
select tests.login_as('albert@studio-a.test');
select is(public.set_loan_note(:a1, 'Moja', tests.op(2))->>'error', 'NOT_BORROWER', 'other member: NOT_BORROWER');
select tests.logout();
select is((select note from loans where asset_id = :a1 and returned_at is null), 'Dla Kasi', 'NOT_BORROWER: note unchanged');
select is((select count(*)::int from activity_events where operation_id = tests.op(2)::text), 0, 'NOT_BORROWER: no event');
rollback to savepoint s;

-- spoza workspace → UNKNOWN_ASSET
savepoint s;
select tests.login_as('piotrek@studio-a.test');
select public.checkout_asset(:a1, tests.op(1), 'Dla Kasi');
select tests.logout();
select tests.login_as('ania@studio-b.test');
select is(public.set_loan_note(:a1, 'Obca', tests.op(2))->>'error', 'UNKNOWN_ASSET', 'other workspace: UNKNOWN_ASSET');
select tests.logout();
select tests.login_as('piotrek@studio-a.test');
select is(public.set_loan_note(:b1, 'Obca', tests.op(3))->>'error', 'UNKNOWN_ASSET', 'asset of other workspace: UNKNOWN_ASSET');
select is(public.set_loan_note('aaaaaaaa-0000-0000-0000-00000000ffff', 'x', tests.op(4))->>'error', 'UNKNOWN_ASSET', 'unknown asset');
select tests.logout();
rollback to savepoint s;

-- brak wypożyczenia lub po zwrocie → NO_ACTIVE_LOAN
savepoint s;
select tests.login_as('piotrek@studio-a.test');
select is(public.set_loan_note(:a1, 'x', tests.op(1))->>'error', 'NO_ACTIVE_LOAN', 'no loan: NO_ACTIVE_LOAN');
select public.checkout_asset(:a1, tests.op(2), 'Dla Kasi');
select public.return_asset(:a1, 'OK', null, null, tests.op(3));
select is(public.set_loan_note(:a1, 'x', tests.op(4))->>'error', 'NO_ACTIVE_LOAN', 'after return: NO_ACTIVE_LOAN');
select tests.logout();
rollback to savepoint s;

-- walidacja wejścia
savepoint s;
select tests.login_as('piotrek@studio-a.test');
select public.checkout_asset(:a1, tests.op(1), 'Dla Kasi');
select is(public.set_loan_note(:a1, 'x', null)->>'error', 'INVALID_INPUT', 'null operation id: INVALID_INPUT');
select is(public.set_loan_note(:a1, repeat('ł', 200) || '🎧', tests.op(2))->>'error', 'INVALID_INPUT', '201 chars: INVALID_INPUT');
select is(public.set_loan_note(:a1, repeat('ł', 199) || '🎧', tests.op(3))->>'ok', 'true', '200 chars: ok');
select tests.logout();
select is((select count(*)::int from activity_events where operation_id = tests.op(2)::text), 0, 'INVALID_INPUT: no event');
rollback to savepoint s;

-- NOT_MEMBER (logged in, no membership)
savepoint s;
select tests.login_as('piotrek@studio-a.test');
select public.checkout_asset(:a1, tests.op(1));
select tests.logout();
delete from public.memberships where user_id = tests.uid('albert@studio-a.test');
select tests.login_as('albert@studio-a.test');
select is(public.set_loan_note(:a1, 'x', tests.op(2))->>'error', 'NOT_MEMBER', 'no membership: NOT_MEMBER');
select tests.logout();
rollback to savepoint s;

-- pusta notatka usuwa: after null, note null, note_updated_* ustawione
savepoint s;
select tests.login_as('piotrek@studio-a.test');
select public.checkout_asset(:a1, tests.op(1), 'Dla Kasi');
select is(public.set_loan_note(:a1, '   ', tests.op(2))->>'ok', 'true', 'clear note ok');
select tests.logout();
select is((select note from loans where asset_id = :a1 and returned_at is null), null, 'cleared: note null');
select is((select note_updated_by from loans where asset_id = :a1 and returned_at is null), tests.uid('piotrek@studio-a.test'),
  'cleared: note_updated_by set');
select is((select payload->'after' from activity_events where operation_id = tests.op(2)::text), 'null'::jsonb, 'cleared: after is JSON null');
select is((select payload->>'before' from activity_events where operation_id = tests.op(2)::text), 'Dla Kasi', 'cleared: before = old note');
rollback to savepoint s;

-- ta sama treść → unchanged, brak zdarzenia, note_updated_* bez zmian
savepoint s;
select tests.login_as('piotrek@studio-a.test');
select public.checkout_asset(:a1, tests.op(1), 'Dla Kasi');
select tests.logout();
update public.loans set note_updated_at = '2026-01-01T00:00:00Z' where asset_id = :a1 and returned_at is null;
select tests.login_as('mateusz@studio-a.test');
select is(public.set_loan_note(:a1, '  Dla Kasi ', tests.op(2)), '{"ok":true,"unchanged":true}'::jsonb, 'same note: unchanged');
select tests.logout();
select is((select count(*)::int from activity_events where operation_id = tests.op(2)::text), 0, 'unchanged: no event');
select is((select note_updated_at from loans where asset_id = :a1 and returned_at is null), '2026-01-01T00:00:00Z'::timestamptz,
  'unchanged: note_updated_at kept');
select is((select note_updated_by from loans where asset_id = :a1 and returned_at is null), tests.uid('piotrek@studio-a.test'),
  'unchanged: note_updated_by kept');
-- both empty is also unchanged
select tests.login_as('piotrek@studio-a.test');
select public.set_loan_note(:a1, '', tests.op(3));
select is(public.set_loan_note(:a1, null, tests.op(4)), '{"ok":true,"unchanged":true}'::jsonb, 'null on empty note: unchanged');
select tests.logout();
rollback to savepoint s;

-- powtórzony operation_id → duplicate, jedno zdarzenie
savepoint s;
select tests.login_as('piotrek@studio-a.test');
select public.checkout_asset(:a1, tests.op(1), 'Dla Kasi');
select public.set_loan_note(:a1, 'Druga', tests.op(2));
select is(public.set_loan_note(:a1, 'Trzecia', tests.op(2)), '{"ok":true,"duplicate":true}'::jsonb, 'repeated operation id: duplicate');
select tests.logout();
select is((select count(*)::int from activity_events where action = 'LOAN_NOTE_UPDATED' and asset_id = :a1), 1, 'duplicate: one event');
select is((select note from loans where asset_id = :a1 and returned_at is null), 'Druga', 'duplicate: note not changed');
rollback to savepoint s;

-- po zwrocie i ponownym pobraniu: nowe wypożyczenie bez notatki, stare zachowuje notatkę
savepoint s;
select tests.login_as('piotrek@studio-a.test');
select public.checkout_asset(:a1, tests.op(1), 'Dla Kasi');
select public.return_asset(:a1, 'OK', null, null, tests.op(2));
select public.checkout_asset(:a1, tests.op(3));
select tests.logout();
select is((select note from loans where asset_id = :a1 and returned_at is null), null, 'new loan: note null');
select is((select note from loans where asset_id = :a1 and returned_at is not null), 'Dla Kasi', 'returned loan keeps note');
rollback to savepoint s;

-- ===== privileges =====
savepoint s;
set local role anon;
select throws_ok($$ select public.set_loan_note('aaaaaaaa-0000-0000-0000-000000000001', 'x', gen_random_uuid()) $$,
  '42501', null, 'anon call of set_loan_note: permission denied');
reset role;
rollback to savepoint s;
-- outside any savepoint: pgTAP keeps its counter in a table, so the last test must not be rolled back
select is(has_function_privilege('anon', 'public.set_loan_note(uuid, text, uuid)', 'execute'), false, 'anon cannot execute set_loan_note');
select is(has_function_privilege('authenticated', 'public.set_loan_note(uuid, text, uuid)', 'execute'), true, 'authenticated can execute set_loan_note');
select is(has_function_privilege('anon', 'public.checkout_asset(uuid, uuid, text)', 'execute'), false, 'anon cannot execute checkout_asset');
select is(has_function_privilege('authenticated', 'public.checkout_asset(uuid, uuid, text)', 'execute'), true, 'authenticated can execute checkout_asset');

select * from finish();
rollback;
