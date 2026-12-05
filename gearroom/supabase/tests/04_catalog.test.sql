begin;
\set helpers_included 1
\ir _helpers.sql
select plan(115);

create function tests.op(n int) returns uuid language sql immutable as
  $$ select ('00000000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid $$;
grant execute on function tests.op(int) to authenticated;

\set a1 '''aaaaaaaa-0000-0000-0000-000000000001'''
\set a2 '''aaaaaaaa-0000-0000-0000-000000000002'''
\set a3 '''aaaaaaaa-0000-0000-0000-000000000003'''
\set b1 '''bbbbbbbb-0000-0000-0000-000000000001'''
\set wsa '''11111111-1111-1111-1111-111111111111'''
\set wsb '''22222222-2222-2222-2222-222222222222'''
\set wsc '''33333333-3333-3333-3333-333333333333'''

-- ===== port of catalog.test.ts: createAsset =====

-- tworzy GR-0004 AVAILABLE w wolnym slocie (trim nazwy i serialu, zdarzenie, licznik)
savepoint s;
select tests.login_as('mateusz@studio-a.test');
select is((public.create_asset('  Aputure 300d ', 'light', ' SN-1 ', 'A-3-1', tests.op(1)))->>'asset_code', 'GR-0004', 'create: GR-0004');
select tests.logout();
select is((select count(*)::int from assets where workspace_id = :wsa and asset_code = 'GR-0004' and name = 'Aputure 300d' and category = 'light'
           and serial = 'SN-1' and home_slot_id = 'A-3-1' and last_slot_id = 'A-3-1' and status = 'AVAILABLE' and version = 1), 1, 'create: asset fields, trimmed');
select is((select next_asset_number from workspaces where id = :wsa), 5, 'create: counter advanced');
select is((select count(*)::int from activity_events where workspace_id = :wsa and action = 'ASSET_CREATED' and operation_id = tests.op(1)::text
           and payload = jsonb_build_object('assetCode', 'GR-0004', 'homeSlotId', 'A-3-1')
           and asset_id = (select id from assets where workspace_id = :wsa and asset_code = 'GR-0004')), 1, 'create: ASSET_CREATED event with payload');
select is((select count(*)::int from activity_events where workspace_id = :wsa), 1, 'create: exactly one event');
rollback to savepoint s;

-- zwracany asset_id wskazuje na utworzony wiersz
savepoint s;
select tests.login_as('mateusz@studio-a.test');
select public.create_asset('Nowa', 'camera', null, 'A-3-1', tests.op(1))->>'asset_id' as new_id \gset
select is(:'new_id'::uuid, (select id from assets where workspace_id = :wsa and asset_code = 'GR-0004'), 'create: returns asset_id');
select tests.logout();
rollback to savepoint s;

-- pusty serial nie jest zapisywany
savepoint s;
select tests.login_as('mateusz@studio-a.test');
select public.create_asset('X', 'lens', '   ', 'A-3-1', tests.op(1));
select tests.logout();
select is((select serial from assets where workspace_id = :wsa and asset_code = 'GR-0004'), null, 'create: blank serial stored as null');
rollback to savepoint s;
savepoint s;
select tests.login_as('mateusz@studio-a.test');
select public.create_asset('X', 'lens', null, 'A-3-1', tests.op(1));
select tests.logout();
select is((select serial from assets where workspace_id = :wsa and asset_code = 'GR-0004'), null, 'create: null serial');
rollback to savepoint s;

-- zajęty slot → SLOT_OCCUPIED (home i last), brak slotu → UNKNOWN_SLOT
savepoint s;
select tests.login_as('mateusz@studio-a.test');
select is((public.create_asset('X', 'lens', null, 'A-2-1', tests.op(1)))->>'error', 'SLOT_OCCUPIED', 'create: occupied slot');
select is((public.create_asset('X', 'lens', null, 'Z-9-9', tests.op(2)))->>'error', 'UNKNOWN_SLOT', 'create: unknown slot');
select is((public.create_asset('X', 'lens', null, null, tests.op(3)))->>'error', 'UNKNOWN_SLOT', 'create: null slot');
select tests.logout();
select is((select next_asset_number from workspaces where id = :wsa), 4, 'create: failures do not burn the counter');
select is((select count(*)::int from activity_events where workspace_id = :wsa), 0, 'create: failures write no event');
rollback to savepoint s;

-- pusta nazwa → EMPTY_NAME
savepoint s;
select tests.login_as('mateusz@studio-a.test');
select is((public.create_asset('   ', 'lens', null, 'A-3-1', tests.op(1)))->>'error', 'EMPTY_NAME', 'create: blank name');
select is((public.create_asset(null, 'lens', null, 'A-3-1', tests.op(2)))->>'error', 'EMPTY_NAME', 'create: null name');
select tests.logout();
rollback to savepoint s;

-- członek → NOT_ADMIN
savepoint s;
select tests.login_as('piotrek@studio-a.test');
select is((public.create_asset('X', 'lens', null, 'A-3-1', tests.op(1)))->>'error', 'NOT_ADMIN', 'create: member NOT_ADMIN');
select tests.logout();
select is((select count(*)::int from assets where workspace_id = :wsa), 3, 'create: member created nothing');
rollback to savepoint s;

-- ten sam operationId → duplicate: true
savepoint s;
select tests.login_as('mateusz@studio-a.test');
select public.create_asset('X', 'lens', null, 'A-3-1', tests.op(1));
select is((public.create_asset('X', 'lens', null, 'A-3-2', tests.op(1)))->>'duplicate', 'true', 'create: same operation id duplicate');
select is((public.create_asset('X', 'lens', null, 'A-3-2', tests.op(1)))->>'ok', 'true', 'create: duplicate is ok:true');
select tests.logout();
select is((select count(*)::int from assets where workspace_id = :wsa), 4, 'create: duplicate created no second asset');
select is((select next_asset_number from workspaces where id = :wsa), 5, 'create: duplicate did not advance counter');
rollback to savepoint s;

-- kategoria: wireless OK, nieznana → INVALID_INPUT (admin), członek → NOT_ADMIN
savepoint s;
select tests.login_as('mateusz@studio-a.test');
select is((public.create_asset('Rode Wireless GO', 'wireless', null, 'A-3-1', tests.op(1)))->>'ok', 'true', 'create: wireless accepted');
select is((public.create_asset('X', 'foo', null, 'A-3-2', tests.op(2)))->>'error', 'INVALID_INPUT', 'create: foo INVALID_INPUT');
select is((public.create_asset('X', 'drone', null, 'A-3-2', tests.op(3)))->>'error', 'INVALID_INPUT', 'create: drone INVALID_INPUT');
select is((public.create_asset('X', null, null, 'A-3-2', tests.op(4)))->>'error', 'INVALID_INPUT', 'create: null category INVALID_INPUT');
select is((public.create_asset('X', 'lens', null, 'A-3-2', null))->>'error', 'INVALID_INPUT', 'create: null operation id INVALID_INPUT');
select tests.logout();
select is((select category from assets where workspace_id = :wsa and asset_code = 'GR-0004'), 'wireless', 'create: wireless stored');
select tests.login_as('piotrek@studio-a.test');
select is((public.create_asset('X', 'drone', null, 'A-3-2', tests.op(5)))->>'error', 'NOT_ADMIN', 'create: member with bad category NOT_ADMIN');
select tests.logout();
rollback to savepoint s;

-- ===== port of catalog.test.ts: updateAsset =====

-- zmiana nazwy (trim, wersja, zdarzenie z listą zmian)
savepoint s;
select tests.login_as('mateusz@studio-a.test');
select is((public.update_asset(:a1, '{"name": " Sony FX3 #2 "}'::jsonb, tests.op(1)))->>'ok', 'true', 'update: name ok');
select tests.logout();
select is((select name from assets where id = :a1), 'Sony FX3 #2', 'update: name trimmed');
select is((select version from assets where id = :a1), 2, 'update: version 2');
select is((select payload from activity_events where operation_id = tests.op(1)::text and action = 'ASSET_UPDATED' and asset_id = :a1), '{"changes": ["name"]}'::jsonb, 'update: event payload changes');
rollback to savepoint s;

-- patch bez faktycznej zmiany → ok, bez zdarzenia i wersji (R4)
savepoint s;
select tests.login_as('mateusz@studio-a.test');
select is((public.update_asset(:a1, '{"name": " Sony FX3 ", "category": "camera", "homeSlotId": "A-2-1"}'::jsonb, tests.op(1)))->>'ok', 'true', 'update: no-op ok');
select tests.logout();
select is((select version from assets where id = :a1), 1, 'update no-op: version unchanged');
select is((select count(*)::int from activity_events where workspace_id = :wsa), 0, 'update no-op: no event');
rollback to savepoint s;

-- pusty patch i nieznane klucze to też no-op
savepoint s;
select tests.login_as('mateusz@studio-a.test');
select is((public.update_asset(:a1, '{}'::jsonb, tests.op(1)))->>'ok', 'true', 'update: empty patch ok');
select is((public.update_asset(:a1, '{"bogus": 1}'::jsonb, tests.op(2)))->>'ok', 'true', 'update: unknown key ignored');
select tests.logout();
select is((select count(*)::int from activity_events where workspace_id = :wsa), 0, 'update empty: no event');
rollback to savepoint s;

-- przeniesienie domu do wolnego slotu przenosi też lastSlotId, gdy sprzęt nie jest pobrany
savepoint s;
select tests.login_as('mateusz@studio-a.test');
select public.update_asset(:a1, '{"homeSlotId": "A-3-3"}'::jsonb, tests.op(1));
select tests.logout();
select is((select home_slot_id || '/' || last_slot_id from assets where id = :a1), 'A-3-3/A-3-3', 'update: home and last moved');
select is((select payload from activity_events where operation_id = tests.op(1)::text), '{"changes": ["homeSlotId"]}'::jsonb, 'update: homeSlotId change payload');
rollback to savepoint s;

-- przeniesienie domu pobranego sprzętu zostawia lastSlotId (null)
savepoint s;
select tests.login_as('piotrek@studio-a.test');
select public.checkout_asset(:a1, tests.op(1));
select tests.login_as('mateusz@studio-a.test');
select is((public.update_asset(:a1, '{"homeSlotId": "A-3-3"}'::jsonb, tests.op(2)))->>'ok', 'true', 'update: move home of checked-out asset ok');
select tests.logout();
select is((select home_slot_id from assets where id = :a1), 'A-3-3', 'update checked-out: home moved');
select is((select last_slot_id from assets where id = :a1), null, 'update checked-out: last stays null');
rollback to savepoint s;

-- zajęty cel → SLOT_OCCUPIED; nieznany → UNKNOWN_SLOT; null → UNKNOWN_SLOT
savepoint s;
select tests.login_as('mateusz@studio-a.test');
select is((public.update_asset(:a1, '{"homeSlotId": "A-2-2"}'::jsonb, tests.op(1)))->>'error', 'SLOT_OCCUPIED', 'update: occupied target');
select is((public.update_asset(:a1, '{"homeSlotId": "Z-9-9"}'::jsonb, tests.op(2)))->>'error', 'UNKNOWN_SLOT', 'update: unknown target');
select is((public.update_asset(:a1, '{"homeSlotId": null}'::jsonb, tests.op(3)))->>'error', 'UNKNOWN_SLOT', 'update: null target');
select tests.logout();
select is((select home_slot_id from assets where id = :a1), 'A-2-1', 'update failures: home unchanged');
rollback to savepoint s;

-- ARCHIVED → NOT_AVAILABLE
savepoint s;
select tests.login_as('mateusz@studio-a.test');
select public.archive_asset(:a1, tests.op(1));
select is((public.update_asset(:a1, '{"name": "Y"}'::jsonb, tests.op(2)))->>'error', 'NOT_AVAILABLE', 'update: archived NOT_AVAILABLE');
select tests.logout();
rollback to savepoint s;

-- pusta nazwa → EMPTY_NAME; członek → NOT_ADMIN
savepoint s;
select tests.login_as('mateusz@studio-a.test');
select is((public.update_asset(:a1, '{"name": " "}'::jsonb, tests.op(1)))->>'error', 'EMPTY_NAME', 'update: blank name');
select tests.logout();
select tests.login_as('piotrek@studio-a.test');
select is((public.update_asset(:a1, '{"name": "Y"}'::jsonb, tests.op(2)))->>'error', 'NOT_ADMIN', 'update: member NOT_ADMIN');
select tests.logout();
select is((select name from assets where id = :a1), 'Sony FX3', 'update failures: name unchanged');
rollback to savepoint s;

-- nieznana kategoria → INVALID_INPUT
savepoint s;
select tests.login_as('mateusz@studio-a.test');
select is((public.update_asset(:a1, '{"category": "drone"}'::jsonb, tests.op(1)))->>'error', 'INVALID_INPUT', 'update: drone');
select is((public.update_asset(:a1, '{"category": "toString"}'::jsonb, tests.op(2)))->>'error', 'INVALID_INPUT', 'update: toString');
select is((public.update_asset(:a1, '{"category": "wireless"}'::jsonb, tests.op(3)))->>'ok', 'true', 'update: wireless accepted');
select is((public.update_asset(:a1, '{"name": 5}'::jsonb, tests.op(4)))->>'error', 'INVALID_INPUT', 'update: non-string name');
select is((public.update_asset(:a1, null, tests.op(5)))->>'error', 'INVALID_INPUT', 'update: null patch');
select is((public.update_asset(:a1, '[]'::jsonb, tests.op(6)))->>'error', 'INVALID_INPUT', 'update: array patch');
select is((public.update_asset(:a1, '{"name": "Z"}'::jsonb, null))->>'error', 'INVALID_INPUT', 'update: null operation id');
select tests.logout();
select is((select category from assets where id = :a1), 'wireless', 'update: wireless stored');
rollback to savepoint s;
savepoint s;
select tests.login_as('piotrek@studio-a.test');
select is((public.update_asset(:a1, '{"category": "drone"}'::jsonb, tests.op(1)))->>'error', 'NOT_ADMIN', 'update: member with bad category NOT_ADMIN');
select tests.logout();
rollback to savepoint s;

-- serial: ustawienie, trim, usunięcie pustym / null; kilka zmian naraz
savepoint s;
select tests.login_as('mateusz@studio-a.test');
select public.update_asset(:a1, '{"serial": " SN-9 ", "name": "Nowa nazwa", "category": "lens"}'::jsonb, tests.op(1));
select tests.logout();
select is((select serial from assets where id = :a1), 'SN-9', 'update: serial set and trimmed');
select is((select payload from activity_events where operation_id = tests.op(1)::text), '{"changes": ["name", "category", "serial"]}'::jsonb, 'update: changes in fixed order');
select tests.login_as('mateusz@studio-a.test');
select public.update_asset(:a1, '{"serial": "  "}'::jsonb, tests.op(2));
select tests.logout();
select is((select serial from assets where id = :a1), null, 'update: blank serial removes it');
select is((select payload from activity_events where operation_id = tests.op(2)::text), '{"changes": ["serial"]}'::jsonb, 'update: serial removal is a change');
select tests.login_as('mateusz@studio-a.test');
select public.update_asset(:a1, '{"serial": "SN-1"}'::jsonb, tests.op(3));
select public.update_asset(:a1, '{"serial": null}'::jsonb, tests.op(4));
select tests.logout();
select is((select serial from assets where id = :a1), null, 'update: null serial removes it');
select is((select version from assets where id = :a1), 5, 'update: version bumped per effective change');
-- usunięcie nieistniejącego serialu to no-op
select tests.login_as('mateusz@studio-a.test');
select public.update_asset(:a1, '{"serial": ""}'::jsonb, tests.op(5));
select tests.logout();
select is((select count(*)::int from activity_events where operation_id = tests.op(5)::text), 0, 'update: removing absent serial is a no-op');
rollback to savepoint s;

-- ten sam operationId → duplicate
savepoint s;
select tests.login_as('mateusz@studio-a.test');
select public.update_asset(:a1, '{"name": "A"}'::jsonb, tests.op(1));
select is((public.update_asset(:a1, '{"name": "B"}'::jsonb, tests.op(1)))->>'duplicate', 'true', 'update: duplicate');
select tests.logout();
select is((select name from assets where id = :a1), 'A', 'update duplicate: second patch ignored');
rollback to savepoint s;

-- ===== port of catalog.test.ts: archiveAsset =====

-- CHECKED_OUT → ACTIVE_LOAN
savepoint s;
select tests.login_as('piotrek@studio-a.test');
select public.checkout_asset(:a1, tests.op(1));
select tests.login_as('mateusz@studio-a.test');
select is((public.archive_asset(:a1, tests.op(2)))->>'error', 'ACTIVE_LOAN', 'archive: checked out ACTIVE_LOAN');
select tests.logout();
select is((select status from assets where id = :a1), 'CHECKED_OUT', 'archive ACTIVE_LOAN: unchanged');
rollback to savepoint s;

-- AVAILABLE → ARCHIVED, sloty null, slot wolny dla create_asset, kod GR-0004 dalej nieużyty
savepoint s;
select tests.login_as('mateusz@studio-a.test');
select is((public.archive_asset(:a1, tests.op(1)))->>'ok', 'true', 'archive: ok');
select tests.logout();
select is((select status || '/' || coalesce(home_slot_id, 'null') || '/' || coalesce(last_slot_id, 'null') || '/' || version from assets where id = :a1), 'ARCHIVED/null/null/2', 'archive: ARCHIVED, slots null, version 2');
select is((select payload from activity_events where operation_id = tests.op(1)::text and action = 'ASSET_ARCHIVED' and asset_id = :a1), '{"formerSlotId": "A-2-1"}'::jsonb, 'archive: event payload');
select tests.login_as('mateusz@studio-a.test');
select is((public.create_asset('Nowa', 'camera', null, 'A-2-1', tests.op(2)))->>'asset_code', 'GR-0004', 'archive: slot reusable, next code GR-0004');
select tests.logout();
rollback to savepoint s;

-- NEEDS_ATTENTION → zgłoszenie zamknięte, potem resolve_issue i checkout → NOT_AVAILABLE
savepoint s;
select tests.login_as('piotrek@studio-a.test');
select public.report_issue(:a1, 'pęknięty', tests.op(1));
select tests.login_as('mateusz@studio-a.test');
select is((public.archive_asset(:a1, tests.op(2)))->>'ok', 'true', 'archive: NEEDS_ATTENTION ok');
select tests.logout();
select is((select status from assets where id = :a1), 'ARCHIVED', 'archive issue: ARCHIVED');
select is((select status from issues where asset_id = :a1), 'RESOLVED', 'archive issue: issue resolved');
select isnt((select resolved_at from issues where asset_id = :a1), null, 'archive issue: resolved_at set');
select is((select payload from activity_events where operation_id = tests.op(2)::text),
          jsonb_build_object('formerSlotId', 'A-2-1', 'resolvedIssueId', (select id from issues where asset_id = :a1)), 'archive issue: payload has resolvedIssueId');
select tests.login_as('mateusz@studio-a.test');
select is((public.resolve_issue((select id from issues where asset_id = :a1), tests.op(3)))->>'error', 'NOT_AVAILABLE', 'archive issue: resolve NOT_AVAILABLE');
select is((public.checkout_asset(:a1, tests.op(4)))->>'error', 'NOT_AVAILABLE', 'archive issue: checkout NOT_AVAILABLE');
select tests.logout();
rollback to savepoint s;

-- członek → NOT_ADMIN; ponowne wycofanie → NOT_AVAILABLE
savepoint s;
select tests.login_as('piotrek@studio-a.test');
select is((public.archive_asset(:a1, tests.op(1)))->>'error', 'NOT_ADMIN', 'archive: member NOT_ADMIN');
select tests.login_as('mateusz@studio-a.test');
select public.archive_asset(:a1, tests.op(2));
select is((public.archive_asset(:a1, tests.op(3)))->>'error', 'NOT_AVAILABLE', 'archive: again NOT_AVAILABLE');
select is((public.archive_asset(:a1, tests.op(2)))->>'duplicate', 'true', 'archive: same operation id duplicate');
select is((public.archive_asset(:a1, null))->>'error', 'INVALID_INPUT', 'archive: null operation id');
select tests.logout();
select is((select count(*)::int from activity_events where asset_id = :a1), 1, 'archive: one event only');
rollback to savepoint s;

-- nextAssetCode liczy też wycofany sprzęt: wycofanie ostatniego nie cofa licznika
savepoint s;
select tests.login_as('mateusz@studio-a.test');
select public.archive_asset(:a3, tests.op(1));
select is((public.create_asset('Nowa', 'camera', null, 'A-1-3', tests.op(2)))->>'asset_code', 'GR-0004', 'archive: archived last asset does not free its code');
select is((public.create_asset('Nowa 2', 'camera', null, 'A-3-1', tests.op(3)))->>'asset_code', 'GR-0005', 'create: counter strictly increases');
select tests.logout();
rollback to savepoint s;

-- ===== dodatkowe: izolacja organizacji i niezależne liczniki =====

-- Piotrek: create_asset → NOT_ADMIN (już wyżej); Mateusz tworzy w A-3-1 → GR-0004 (już wyżej)

-- kody są niezależne między organizacjami
savepoint s;
select tests.login_as('bartek@bartek.test');
select is((public.create_asset('Nowa lampa', 'light', null, 'A-1-2', tests.op(1)))->>'asset_code', 'GR-0002', 'Bartek: first new asset GR-0002 in his workspace');
select tests.logout();
select is((select count(*)::int from assets where workspace_id = :wsc and asset_code = 'GR-0002'), 1, 'Bartek: asset in his workspace');
select is((select next_asset_number from workspaces where id = :wsa), 4, 'Bartek: Studio A counter untouched');
rollback to savepoint s;

-- Ania: cudze id → UNKNOWN_ASSET, zero zmian w Studiu A
savepoint s;
select tests.login_as('ania@studio-b.test');
select is((public.update_asset(:a1, '{"name": "Hacked"}'::jsonb, tests.op(1)))->>'error', 'UNKNOWN_ASSET', 'Ania: update Studio A asset UNKNOWN_ASSET');
select is((public.archive_asset(:a1, tests.op(2)))->>'error', 'UNKNOWN_ASSET', 'Ania: archive Studio A asset UNKNOWN_ASSET');
select is((public.archive_asset('aaaaaaaa-0000-0000-0000-00000000ffff', tests.op(3)))->>'error', 'UNKNOWN_ASSET', 'Ania: archive random id UNKNOWN_ASSET');
select tests.logout();
select is((select name || '/' || status || '/' || version from assets where id = :a1), 'Sony FX3/AVAILABLE/1', 'Ania: Studio A asset untouched');
select is((select count(*)::int from activity_events where workspace_id = :wsa), 0, 'Ania: no events in Studio A');
rollback to savepoint s;

-- Ania: create_asset działa w jej szafie; sloty Studia A nie wpływają na jej wynik
savepoint s;
select tests.login_as('ania@studio-b.test');
-- A-1-1 jest wolny w Studiu A, ale zajęty w szafie Ani (mikroport): liczy się tylko jej workspace
select is((public.create_asset('X', 'lens', null, 'A-1-1', tests.op(1)))->>'error', 'SLOT_OCCUPIED', 'Ania: A-1-1 occupied in her own cabinet');
-- A-3-3 istnieje w regale Studia A, ale nie w jej szafie (4 poziomy x 2)
select is((public.create_asset('X', 'lens', null, 'A-3-3', tests.op(2)))->>'error', 'UNKNOWN_SLOT', 'Ania: A-3-3 does not exist in her cabinet');
select is((public.create_asset('Obiektyw 2', 'lens', null, 'A-2-1', tests.op(3)))->>'asset_code', 'GR-0003', 'Ania: free slot in her cabinet, GR-0003');
select tests.logout();
select is((select count(*)::int from assets where workspace_id = :wsb), 3, 'Ania: asset created in Studio B');
select is((select count(*)::int from assets where workspace_id = :wsa), 3, 'Ania: Studio A unchanged');
select is((select workspace_id from assets where asset_code = 'GR-0003' and name = 'Obiektyw 2'), '22222222-2222-2222-2222-222222222222'::uuid, 'Ania: new asset belongs to Studio B');
rollback to savepoint s;

-- Mateusz nie może przenieść sprzętu do slotu istniejącego tylko w innym workspace ani zająć slotu Studia B
savepoint s;
select tests.login_as('mateusz@studio-a.test');
select is((public.update_asset(:a1, '{"homeSlotId": "A-4-1"}'::jsonb, tests.op(1)))->>'error', 'UNKNOWN_SLOT', 'Mateusz: A-4-1 exists only in Studio B cabinet');
select is((public.create_asset('X', 'lens', null, 'A-4-2', tests.op(2)))->>'error', 'UNKNOWN_SLOT', 'Mateusz: create in A-4-2 UNKNOWN_SLOT');
select tests.logout();
rollback to savepoint s;

-- użytkownik bez organizacji → NOT_MEMBER (przed INVALID_INPUT)
savepoint s;
select tests.login_as('zosia@nowa.test');
select is((public.create_asset('X', 'lens', null, 'A-1-1', null))->>'error', 'NOT_MEMBER', 'Zosia: create NOT_MEMBER');
select is((public.update_asset(:a1, '{"name":"x"}'::jsonb, tests.op(1)))->>'error', 'NOT_MEMBER', 'Zosia: update NOT_MEMBER');
select is((public.archive_asset(:a1, tests.op(2)))->>'error', 'NOT_MEMBER', 'Zosia: archive NOT_MEMBER');
select tests.logout();
rollback to savepoint s;

-- bezpośredni zapis zablokowany, uprawnienia
savepoint s;
select tests.login_as('mateusz@studio-a.test');
select throws_ok(format($q$insert into public.assets (workspace_id, asset_code, name, category, home_slot_id) values (%L, 'GR-9999', 'X', 'lens', 'A-3-1')$q$, '11111111-1111-1111-1111-111111111111'),
  '42501', null, 'admin cannot insert assets directly');
select tests.logout();
rollback to savepoint s;

select is(has_function_privilege('anon', 'public.create_asset(text, text, text, text, uuid)', 'execute'), false, 'anon cannot create_asset');
select is(has_function_privilege('anon', 'public.update_asset(uuid, jsonb, uuid)', 'execute'), false, 'anon cannot update_asset');
select is(has_function_privilege('anon', 'public.archive_asset(uuid, uuid)', 'execute'), false, 'anon cannot archive_asset');
select is(has_function_privilege('authenticated', 'public.create_asset(text, text, text, text, uuid)', 'execute'), true, 'authenticated can create_asset');
select is(has_function_privilege('authenticated', 'public.update_asset(uuid, jsonb, uuid)', 'execute'), true, 'authenticated can update_asset');
select is(has_function_privilege('authenticated', 'public.archive_asset(uuid, uuid)', 'execute'), true, 'authenticated can archive_asset');

select * from finish();
rollback;
