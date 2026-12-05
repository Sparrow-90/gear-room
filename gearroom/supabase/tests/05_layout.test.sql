begin;
\set helpers_included 1
\ir _helpers.sql
select plan(143);

create function tests.op(n int) returns uuid language sql immutable as
  $$ select ('00000000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid $$;
-- Studio A's saved shelf F-A (seed) and the cabinet F-B from layout.test.ts, each with optional overrides.
create function tests.fa(p_over jsonb default '{}') returns jsonb language sql immutable as
  $$ select '{"id": "F-A", "type": "shelf", "prefix": "A", "label": "REGAŁ A", "x": -1, "z": -2.75, "rotation": 0}'::jsonb || p_over $$;
create function tests.cab(p_over jsonb default '{}') returns jsonb language sql immutable as
  $$ select '{"id": "F-B", "type": "cabinet", "prefix": "B", "label": "Szafa B", "x": 2.5, "z": 0.25, "rotation": 0}'::jsonb || p_over $$;
-- Studio A fixtures and slots as one comparable value (used to prove "nothing changed").
create function tests.layout_a() returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'room', (select jsonb_build_array(layout_version, next_fixture_prefix) from public.rooms
             where workspace_id = '11111111-1111-1111-1111-111111111111'),
    'fixtures', (select jsonb_agg(to_jsonb(f) order by f.id) from public.fixtures f
                 where f.workspace_id = '11111111-1111-1111-1111-111111111111'),
    'slots', (select jsonb_agg(to_jsonb(s) order by s.id) from public.slots s
              where s.workspace_id = '11111111-1111-1111-1111-111111111111'))
$$;
grant execute on function tests.op(int), tests.fa(jsonb), tests.cab(jsonb), tests.layout_a() to authenticated;

\set a1 '''aaaaaaaa-0000-0000-0000-000000000001'''
\set a2 '''aaaaaaaa-0000-0000-0000-000000000002'''
\set a3 '''aaaaaaaa-0000-0000-0000-000000000003'''
\set wsa '''11111111-1111-1111-1111-111111111111'''
\set wsb '''22222222-2222-2222-2222-222222222222'''

select tests.layout_a() as layout_a0 \gset

-- ===== fixture_types: reference table, FIXTURE_TYPES values, read-only =====
select tests.login_as('piotrek@studio-a.test');
select results_eq(
  'select type, width, depth, height, levels, slots_per_level from public.fixture_types order by type',
  $$ values ('cabinet', 1::numeric, 0.5::numeric, 2.0::numeric, 4, 2), ('case', 1, 0.5, 0.35, 1, 2),
            ('hanger', 1.5, 0.3, 2.0, 1, 6), ('pegboard', 1.2, 0.2, 1.85, 2, 4),
            ('shelf', 2, 0.5, 2.1, 3, 3), ('stand_box', 1, 0.5, 0.8, 2, 4), ('table', 1.5, 1, 0.75, 1, 3) $$,
  'fixture_types: FIXTURE_TYPES values, readable by members');
select throws_ok($$ insert into public.fixture_types values ('sofa', 1, 1, 1, 1, 1) $$, '42501', null,
  'fixture_types: authenticated cannot insert');
select throws_ok($$ update public.fixture_types set width = 9 $$, '42501', null, 'fixture_types: authenticated cannot update');
select tests.logout();
select is((select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname in ('next_prefix', 'prefix_before')
             and has_function_privilege('authenticated', p.oid, 'execute')), 0, 'next_prefix / prefix_before helpers are not callable by clients');

-- ===== port of layout.test.ts: validateLayout =====

-- seed nie ma problemów (zapis seeda bez zmian → ok, wersja 1)
savepoint s;
select tests.login_as('mateusz@studio-a.test');
select is(public.save_layout(jsonb_build_array(tests.fa()), 1, tests.op(1)), '{"ok": true, "layout_version": 1}'::jsonb,
  'validate: seed has no issues (no-op save)');
select tests.logout();
rollback to savepoint s;

-- nachodząca szafa → OVERLAP
savepoint s;
select tests.login_as('mateusz@studio-a.test');
select is(public.save_layout(jsonb_build_array(tests.fa(), tests.cab('{"x": -0.5, "z": -2.75}')), 1, tests.op(1)),
  '{"ok": false, "error": "INVALID_LAYOUT", "issues": [{"code": "OVERLAP", "fixtureIds": ["F-A", "F-B"]}]}'::jsonb,
  'validate: overlapping cabinet → OVERLAP');
select tests.logout();
rollback to savepoint s;

-- x=3.9 → OUT_OF_ROOM w TS; przez RPC 3.9 jest poza siatką, więc strażnik kształtu daje INVALID_LAYOUT bez issues.
-- Ten sam przypadek na siatce: x=4 (szafa x 3.5..4.5) → OUT_OF_ROOM.
savepoint s;
select tests.login_as('mateusz@studio-a.test');
select is(public.save_layout(jsonb_build_array(tests.fa(), tests.cab('{"x": 3.9}')), 1, tests.op(1)),
  '{"ok": false, "error": "INVALID_LAYOUT"}'::jsonb, 'validate: x=3.9 is off-grid → INVALID_LAYOUT without issues');
select is(public.save_layout(jsonb_build_array(tests.fa(), tests.cab('{"x": 4}')), 1, tests.op(2)),
  '{"ok": false, "error": "INVALID_LAYOUT", "issues": [{"code": "OUT_OF_ROOM", "fixtureId": "F-B"}]}'::jsonb,
  'validate: cabinet beyond the 8×6 room → OUT_OF_ROOM');
select is(public.save_layout(jsonb_build_array(tests.fa(), tests.cab('{"z": 3.25}')), 1, tests.op(3)),
  '{"ok": false, "error": "INVALID_LAYOUT", "issues": [{"code": "OUT_OF_ROOM", "fixtureId": "F-B"}]}'::jsonb,
  'validate: cabinet beyond the back wall (z) → OUT_OF_ROOM');
select tests.logout();
rollback to savepoint s;

-- stykające się krawędzie to nie problem
savepoint s;
select tests.login_as('mateusz@studio-a.test');
select is(public.save_layout(jsonb_build_array(tests.fa(), tests.cab('{"x": 0.5, "z": -2.75}'),
            tests.cab('{"id": "F-C", "prefix": "C", "label": "Szafa C", "x": 3.5, "z": -2.75}')), 1, tests.op(1)),
  '{"ok": true, "layout_version": 2}'::jsonb, 'validate: touching edges (fixture and wall) are fine');
select tests.logout();
rollback to savepoint s;

-- pusta nazwa → EMPTY_NAME
savepoint s;
select tests.login_as('mateusz@studio-a.test');
select is(public.save_layout(jsonb_build_array(tests.fa(), tests.cab('{"label": "   "}')), 1, tests.op(1)),
  '{"ok": false, "error": "INVALID_LAYOUT", "issues": [{"code": "EMPTY_NAME", "fixtureId": "F-B"}]}'::jsonb,
  'validate: blank name → EMPTY_NAME');
select tests.logout();
rollback to savepoint s;

-- dwa „Regał A” → DUPLICATE_NAME (po przycięciu, bez wielkości liter)
savepoint s;
select tests.login_as('mateusz@studio-a.test');
select is(public.save_layout(jsonb_build_array(tests.fa(), tests.cab('{"label": " Regał A "}')), 1, tests.op(1)),
  '{"ok": false, "error": "INVALID_LAYOUT", "issues": [{"code": "DUPLICATE_NAME", "fixtureIds": ["F-A", "F-B"]}]}'::jsonb,
  'validate: " Regał A " vs "REGAŁ A" → DUPLICATE_NAME');
select tests.logout();
rollback to savepoint s;

-- usunięcie F-A ze sprzętem → REMOVED_WITH_ASSETS z GR-0001..3 (id sprzętu, w kolejności kodów)
savepoint s;
select tests.login_as('mateusz@studio-a.test');
select is(public.save_layout('[]'::jsonb, 1, tests.op(1)),
  jsonb_build_object('ok', false, 'error', 'INVALID_LAYOUT', 'issues', jsonb_build_array(
    jsonb_build_object('code', 'REMOVED_WITH_ASSETS', 'fixtureId', 'F-A', 'assetIds', jsonb_build_array(:a1, :a2, :a3)))),
  'validate: removing F-A with assets → REMOVED_WITH_ASSETS');
select tests.logout();
select is(tests.layout_a(), :'layout_a0'::jsonb, 'validate: rejected removal changes nothing');
rollback to savepoint s;

-- usunięcie modułu zajętego tylko przez lastSlotId zwróconego sprzętu → REMOVED_WITH_ASSETS
savepoint s;
select tests.login_as('mateusz@studio-a.test');
select is(public.save_layout(jsonb_build_array(tests.fa(), tests.cab()), 1, tests.op(1))->>'ok', 'true', 'lastSlot: add F-B');
select tests.logout();
select tests.login_as('piotrek@studio-a.test');
select is(public.checkout_asset(:a1, tests.op(2))->>'ok', 'true', 'lastSlot: Piotrek checks out GR-0001');
select tests.logout();
select tests.login_as('mateusz@studio-a.test');
select is(public.return_asset(:a1, 'OK', null, 'B-1-1', tests.op(3))->>'ok', 'true', 'lastSlot: admin returns it to B-1-1');
select is((select home_slot_id from assets where id = :a1), 'A-2-1', 'lastSlot: home stays A-2-1');
select is(public.save_layout(jsonb_build_array(tests.fa()), 2, tests.op(4)),
  jsonb_build_object('ok', false, 'error', 'INVALID_LAYOUT', 'issues', jsonb_build_array(
    jsonb_build_object('code', 'REMOVED_WITH_ASSETS', 'fixtureId', 'F-B', 'assetIds', jsonb_build_array(:a1)))),
  'lastSlot: removing F-B held only by lastSlotId → REMOVED_WITH_ASSETS');
select tests.logout();
rollback to savepoint s;

-- ===== validateLayout — obrót i sprzęt z katalogu =====

-- szafa obrócona o 90° nachodzi na F-A tylko po obrocie
savepoint s;
select tests.login_as('mateusz@studio-a.test');
-- TS uses z=-2.25 (edges at -2.75, off the grid); on the grid the 90° cabinet at z=-2.5 spans x -0.5..0, z -3..-2
select is(public.save_layout(jsonb_build_array(tests.fa(), tests.cab('{"x": -0.25, "z": -2.5, "rotation": 90}')), 1, tests.op(1)),
  '{"ok": false, "error": "INVALID_LAYOUT", "issues": [{"code": "OVERLAP", "fixtureIds": ["F-A", "F-B"]}]}'::jsonb,
  'rotation: cabinet at 90° overlaps F-A');
select tests.logout();
rollback to savepoint s;
savepoint s;
select tests.login_as('mateusz@studio-a.test');
-- at 0° the same centre is off-grid for a 1×0.5 cabinet (edges at -0.75), so the 0° case uses x=-0.5 (spans z -2.5..-2, touches F-A)
select is(public.save_layout(jsonb_build_array(tests.fa(), tests.cab('{"x": -0.5, "z": -2.25}')), 1, tests.op(1)),
  '{"ok": true, "layout_version": 2}'::jsonb, 'rotation: cabinet at 0° only touches F-A');
select tests.logout();
rollback to savepoint s;

-- obrócony moduł stykający się ze ścianą jest poprawny; wysunięty poza nią → OUT_OF_ROOM
savepoint s;
select tests.login_as('mateusz@studio-a.test');
select is(public.save_layout(jsonb_build_array(tests.fa(), tests.cab('{"x": 4.25, "z": 0, "rotation": 270}')), 1, tests.op(1)),
  '{"ok": false, "error": "INVALID_LAYOUT", "issues": [{"code": "OUT_OF_ROOM", "fixtureId": "F-B"}]}'::jsonb,
  'rotation: 270° cabinet past the right wall → OUT_OF_ROOM');
select is(public.save_layout(jsonb_build_array(tests.fa(), tests.cab('{"x": 3.75, "z": 0, "rotation": 270}')), 1, tests.op(2)),
  '{"ok": true, "layout_version": 2}'::jsonb, 'rotation: 270° cabinet touching the right wall is fine');
select is((select jsonb_build_array(x, z, rotation) from fixtures where workspace_id = :wsa and id = 'F-B'),
  '[3.75, 0, 270]'::jsonb, 'rotation: position and rotation stored');
select tests.logout();
rollback to savepoint s;

-- REMOVED_WITH_ASSETS podaje id (nie kody) sprzętu utworzonego przez create_asset
savepoint s;
select tests.login_as('mateusz@studio-a.test');
select is(public.save_layout(jsonb_build_array(tests.fa(), tests.cab()), 1, tests.op(1))->>'ok', 'true', 'catalog: add F-B');
select public.create_asset('Aputure', 'light', null, 'B-2-1', tests.op(2))->>'asset_id' as new_id \gset
select is((select asset_code from assets where id = :'new_id'), 'GR-0004', 'catalog: created GR-0004 in B-2-1');
select is(public.save_layout(jsonb_build_array(tests.fa()), 2, tests.op(3)),
  jsonb_build_object('ok', false, 'error', 'INVALID_LAYOUT', 'issues', jsonb_build_array(
    jsonb_build_object('code', 'REMOVED_WITH_ASSETS', 'fixtureId', 'F-B', 'assetIds', jsonb_build_array(:'new_id')))),
  'catalog: REMOVED_WITH_ASSETS lists the asset id');
select tests.logout();
rollback to savepoint s;

-- wszystkie rodzaje problemów naraz: kolejność jak w validateLayout
savepoint s;
select tests.login_as('mateusz@studio-a.test');
select is(public.save_layout(jsonb_build_array(
    tests.cab('{"id": "F-B", "prefix": "B", "label": "", "x": 4}'),
    tests.cab('{"id": "F-C", "prefix": "C", "label": "Dup", "x": 1.5, "z": 0.25}'),
    tests.cab('{"id": "F-D", "prefix": "D", "label": " dup ", "x": 2, "z": 0.25}'),
    tests.cab('{"id": "F-E", "prefix": "E", "label": "DUP", "x": -3.5, "z": 2.75}')), 1, tests.op(1)),
  jsonb_build_object('ok', false, 'error', 'INVALID_LAYOUT', 'issues', jsonb_build_array(
    '{"code": "OUT_OF_ROOM", "fixtureId": "F-B"}'::jsonb,
    '{"code": "EMPTY_NAME", "fixtureId": "F-B"}'::jsonb,
    '{"code": "OVERLAP", "fixtureIds": ["F-C", "F-D"]}'::jsonb,
    '{"code": "DUPLICATE_NAME", "fixtureIds": ["F-C", "F-D", "F-E"]}'::jsonb,
    jsonb_build_object('code', 'REMOVED_WITH_ASSETS', 'fixtureId', 'F-A', 'assetIds', jsonb_build_array(:a1, :a2, :a3)))),
  'validate: issue order OUT_OF_ROOM, EMPTY_NAME, OVERLAP, DUPLICATE_NAME, REMOVED_WITH_ASSETS');
select tests.logout();
rollback to savepoint s;

-- wycofany sprzęt nie blokuje usunięcia modułu
savepoint s;
select tests.login_as('mateusz@studio-a.test');
select public.archive_asset(:a1, tests.op(1)), public.archive_asset(:a2, tests.op(2)), public.archive_asset(:a3, tests.op(3));
select is(public.save_layout('[]'::jsonb, 1, tests.op(4)), '{"ok": true, "layout_version": 2}'::jsonb,
  'archived: F-A with only archived assets can be removed');
select tests.logout();
select is((select count(*)::int from slots where workspace_id = :wsa), 0, 'archived: F-A slots removed');
rollback to savepoint s;

-- ===== port of layout.test.ts: saveLayout =====

-- członek → NOT_ADMIN
savepoint s;
select tests.login_as('piotrek@studio-a.test');
select is(public.save_layout(jsonb_build_array(tests.fa(), tests.cab()), 1, tests.op(1)), '{"ok": false, "error": "NOT_ADMIN"}'::jsonb,
  'save: Piotrek → NOT_ADMIN');
select tests.logout();
select is(tests.layout_a(), :'layout_a0'::jsonb, 'save: NOT_ADMIN changes nothing');
rollback to savepoint s;

-- nieaktualna wersja → LAYOUT_CONFLICT
savepoint s;
select tests.login_as('mateusz@studio-a.test');
select is(public.save_layout(jsonb_build_array(tests.fa(), tests.cab()), 0, tests.op(1)), '{"ok": false, "error": "LAYOUT_CONFLICT"}'::jsonb,
  'save: stale version → LAYOUT_CONFLICT');
select is(public.save_layout(jsonb_build_array(tests.fa(), tests.cab()), 2, tests.op(2)), '{"ok": false, "error": "LAYOUT_CONFLICT"}'::jsonb,
  'save: future version → LAYOUT_CONFLICT');
select is(public.save_layout(jsonb_build_array(tests.fa(), tests.cab()), null, tests.op(3)), '{"ok": false, "error": "LAYOUT_CONFLICT"}'::jsonb,
  'save: null version → LAYOUT_CONFLICT');
-- version is checked before the layout itself
select is(public.save_layout('"junk"'::jsonb, 0, tests.op(4)), '{"ok": false, "error": "LAYOUT_CONFLICT"}'::jsonb,
  'save: version checked before shape');
select tests.logout();
select is(tests.layout_a(), :'layout_a0'::jsonb, 'save: LAYOUT_CONFLICT changes nothing');
select is((select count(*)::int from activity_events where workspace_id = :wsa), 0, 'save: LAYOUT_CONFLICT writes no event');
rollback to savepoint s;

-- niepoprawny układ → INVALID_LAYOUT
savepoint s;
select tests.login_as('mateusz@studio-a.test');
select is(public.save_layout(jsonb_build_array(tests.fa(), tests.cab('{"x": 3.9}')), 1, tests.op(1)), '{"ok": false, "error": "INVALID_LAYOUT"}'::jsonb,
  'save: invalid layout → INVALID_LAYOUT');
select tests.logout();
select is(tests.layout_a(), :'layout_a0'::jsonb, 'save: INVALID_LAYOUT changes nothing');
select is((select count(*)::int from activity_events where workspace_id = :wsa), 0, 'save: INVALID_LAYOUT writes no event');
rollback to savepoint s;

-- dodanie szafy → 8 nowych slotów B-1-1…B-4-2, next_fixture_prefix C, wersja 2 i zdarzenie
savepoint s;
select tests.login_as('mateusz@studio-a.test');
select is(public.save_layout(jsonb_build_array(tests.fa(), tests.cab()), 1, tests.op(1)), '{"ok": true, "layout_version": 2}'::jsonb,
  'add: ok with new version');
select tests.logout();
select results_eq(
  $$ select id, label, level, slot_index from slots where workspace_id = '11111111-1111-1111-1111-111111111111' and fixture_id = 'F-B' order by level, slot_index $$,
  $$ values ('B-1-1', 'B·1·1', 1, 1), ('B-1-2', 'B·1·2', 1, 2), ('B-2-1', 'B·2·1', 2, 1), ('B-2-2', 'B·2·2', 2, 2),
            ('B-3-1', 'B·3·1', 3, 1), ('B-3-2', 'B·3·2', 3, 2), ('B-4-1', 'B·4·1', 4, 1), ('B-4-2', 'B·4·2', 4, 2) $$,
  'add: 8 slots B-1-1…B-4-2 with labels');
select is((select jsonb_agg(to_jsonb(s) order by s.id) from slots s where workspace_id = :wsa and fixture_id = 'F-A'),
  (:'layout_a0'::jsonb)->'slots', 'add: F-A slots unchanged');
select is((select jsonb_build_array(layout_version, next_fixture_prefix) from rooms where workspace_id = :wsa), '[2, "C"]'::jsonb,
  'add: version 2, next prefix C');
select is((select array_agg(id order by id) from fixtures where workspace_id = :wsa), array['F-A', 'F-B'], 'add: fixtures F-A, F-B');
select is((select to_jsonb(f) - 'workspace_id' from fixtures f where workspace_id = :wsa and id = 'F-B'),
  '{"id": "F-B", "type": "cabinet", "prefix": "B", "label": "Szafa B", "x": 2.5, "z": 0.25, "rotation": 0}'::jsonb, 'add: F-B row');
select is((select count(*)::int from activity_events where workspace_id = :wsa and action = 'LAYOUT_SAVED' and operation_id = tests.op(1)::text
           and asset_id is null and actor_id = tests.uid('mateusz@studio-a.test')
           and payload = '{"added": ["F-B"], "removed": [], "moved": [], "renamed": []}'::jsonb), 1, 'add: LAYOUT_SAVED event');
select is((select count(*)::int from activity_events where workspace_id = :wsa), 1, 'add: exactly one event');
rollback to savepoint s;

-- przesunięcie F-A zachowuje id slotów
savepoint s;
select tests.login_as('mateusz@studio-a.test');
select is(public.save_layout(jsonb_build_array(tests.fa('{"x": 1}')), 1, tests.op(1)), '{"ok": true, "layout_version": 2}'::jsonb, 'move: ok');
select tests.logout();
select is((select jsonb_agg(to_jsonb(s) order by s.id) from slots s where workspace_id = :wsa), (:'layout_a0'::jsonb)->'slots', 'move: slots unchanged');
select is((select x from fixtures where workspace_id = :wsa and id = 'F-A'), 1::numeric, 'move: x = 1');
select is((select payload from activity_events where workspace_id = :wsa), '{"added": [], "removed": [], "moved": ["F-A"], "renamed": []}'::jsonb,
  'move: payload');
select is((select count(*)::int from assets where workspace_id = :wsa and version = 1 and home_slot_id = last_slot_id), 3, 'move: assets untouched');
rollback to savepoint s;

-- usunięcie B, a potem dodanie nowego modułu → prefiks C
savepoint s;
select tests.login_as('mateusz@studio-a.test');
select is(public.save_layout(jsonb_build_array(tests.fa(), tests.cab()), 1, tests.op(1))->>'ok', 'true', 'reuse: add B');
select is(public.save_layout(jsonb_build_array(tests.fa()), 2, tests.op(2)), '{"ok": true, "layout_version": 3}'::jsonb, 'reuse: remove B');
select tests.logout();
select is((select count(*)::int from slots where workspace_id = :wsa and fixture_id = 'F-B'), 0, 'reuse: B slots gone');
select is((select payload from activity_events where workspace_id = :wsa and operation_id = tests.op(2)::text),
  '{"added": [], "removed": ["F-B"], "moved": [], "renamed": []}'::jsonb, 'reuse: removal payload');
select is((select next_fixture_prefix from rooms where workspace_id = :wsa), 'C', 'reuse: next prefix stays C');
select tests.login_as('mateusz@studio-a.test');
select is(public.save_layout(jsonb_build_array(tests.fa(), tests.cab('{"id": "F-C", "prefix": "C", "label": "Szafa C"}')), 3, tests.op(3)),
  '{"ok": true, "layout_version": 4}'::jsonb, 'reuse: add C');
select tests.logout();
select is((select array_agg(id order by id) from fixtures where workspace_id = :wsa), array['F-A', 'F-C'], 'reuse: fixtures F-A, F-C');
select is((select min(id) from slots where workspace_id = :wsa and fixture_id = 'F-C'), 'C-1-1', 'reuse: C-1-1');
select is((select jsonb_build_array(layout_version, next_fixture_prefix) from rooms where workspace_id = :wsa), '[4, "D"]'::jsonb,
  'reuse: version 4, next prefix D');
rollback to savepoint s;

-- ten sam operation_id → duplicate: true
savepoint s;
select tests.login_as('mateusz@studio-a.test');
select is(public.save_layout(jsonb_build_array(tests.fa(), tests.cab()), 1, tests.op(1))->>'ok', 'true', 'dup: first save');
select is(public.save_layout(jsonb_build_array(tests.fa(), tests.cab()), 1, tests.op(1)), '{"ok": true, "duplicate": true}'::jsonb,
  'dup: same operation id → duplicate');
-- the duplicate check comes first: a member replaying the admin's operation id also gets duplicate
select tests.logout();
select tests.login_as('piotrek@studio-a.test');
select is(public.save_layout('[]'::jsonb, 0, tests.op(1)), '{"ok": true, "duplicate": true}'::jsonb, 'dup: checked before admin and version');
select tests.logout();
select is((select jsonb_build_array(layout_version, next_fixture_prefix) from rooms where workspace_id = :wsa), '[2, "C"]'::jsonb,
  'dup: state saved once');
select is((select count(*)::int from activity_events where workspace_id = :wsa), 1, 'dup: one event');
rollback to savepoint s;

-- przesunięcie i obrót F-A zachowuje id slotów
savepoint s;
select tests.login_as('mateusz@studio-a.test');
select is(public.save_layout(jsonb_build_array(tests.fa('{"x": -3.75, "z": 0, "rotation": 90}')), 1, tests.op(1)),
  '{"ok": true, "layout_version": 2}'::jsonb, 'move+rotate: ok');
select tests.logout();
select is((select jsonb_agg(to_jsonb(s) order by s.id) from slots s where workspace_id = :wsa), (:'layout_a0'::jsonb)->'slots',
  'move+rotate: slots unchanged');
select is((select payload from activity_events where workspace_id = :wsa), '{"added": [], "removed": [], "moved": ["F-A"], "renamed": []}'::jsonb,
  'move+rotate: payload');
rollback to savepoint s;

-- ===== strażnik tożsamości modułów → INVALID_LAYOUT =====
savepoint s;
select tests.login_as('mateusz@studio-a.test');
select is(public.save_layout(jsonb_build_array(tests.fa(), tests.fa('{"label": "Regał A2", "x": 2, "z": 0.25}')), 1, tests.op(1)),
  '{"ok": false, "error": "INVALID_LAYOUT"}'::jsonb, 'identity: repeated id');
select is(public.save_layout(jsonb_build_array(tests.fa(), tests.cab('{"prefix": "A"}')), 1, tests.op(2)),
  '{"ok": false, "error": "INVALID_LAYOUT"}'::jsonb, 'identity: id F-B with prefix A');
select is(public.save_layout(jsonb_build_array(tests.fa(), tests.cab('{"id": "F-X", "prefix": "A"}')), 1, tests.op(3)),
  '{"ok": false, "error": "INVALID_LAYOUT"}'::jsonb, 'identity: id F-X with prefix A');
select is(public.save_layout(jsonb_build_array(tests.fa('{"type": "cabinet"}')), 1, tests.op(4)),
  '{"ok": false, "error": "INVALID_LAYOUT"}'::jsonb, 'identity: existing fixture changes type');
select is(public.save_layout(jsonb_build_array(tests.fa('{"prefix": "Z"}')), 1, tests.op(5)),
  '{"ok": false, "error": "INVALID_LAYOUT"}'::jsonb, 'identity: existing fixture changes prefix');
select is(public.save_layout(jsonb_build_array(tests.fa(), tests.cab(), tests.cab('{"label": "Szafa B2", "x": 1.5}')), 1, tests.op(6)),
  '{"ok": false, "error": "INVALID_LAYOUT"}'::jsonb, 'identity: two new fixtures with the same prefix');
select tests.logout();
select is(tests.layout_a(), :'layout_a0'::jsonb, 'identity: rejections change nothing');
rollback to savepoint s;

-- nowy moduł z prefiksem poniżej next_fixture_prefix (ponowne użycie usuniętego B)
savepoint s;
select tests.login_as('mateusz@studio-a.test');
select public.save_layout(jsonb_build_array(tests.fa(), tests.cab()), 1, tests.op(1));
select public.save_layout(jsonb_build_array(tests.fa()), 2, tests.op(2));
select is(public.save_layout(jsonb_build_array(tests.fa(), tests.cab()), 3, tests.op(3)),
  '{"ok": false, "error": "INVALID_LAYOUT"}'::jsonb, 'identity: reusing removed prefix B');
select tests.logout();
rollback to savepoint s;

-- nowy moduł z prefiksem powyżej licznika jest dozwolony, licznik przeskakuje dalej
savepoint s;
select tests.login_as('mateusz@studio-a.test');
select is(public.save_layout(jsonb_build_array(tests.fa(), tests.cab('{"id": "F-D", "prefix": "D"}')), 1, tests.op(1)),
  '{"ok": true, "layout_version": 2}'::jsonb, 'identity: prefix D above the counter is allowed');
select tests.logout();
select is((select next_fixture_prefix from rooms where workspace_id = :wsa), 'E', 'identity: counter jumps to E');
select is((select count(*)::int from slots where workspace_id = :wsa and fixture_id = 'F-D' and id like 'D-%'), 8, 'identity: D slots');
rollback to savepoint s;

-- licznik po Z to AA, po AZ to BA (nextPrefix)
savepoint s;
update rooms set next_fixture_prefix = 'Z' where workspace_id = :wsa;
select tests.login_as('mateusz@studio-a.test');
select is(public.save_layout(jsonb_build_array(tests.fa(), tests.cab('{"id": "F-Z", "prefix": "Z"}')), 1, tests.op(1))->>'ok', 'true',
  'prefix: add Z');
select tests.logout();
select is((select next_fixture_prefix from rooms where workspace_id = :wsa), 'AA', 'prefix: after Z comes AA');
select tests.login_as('mateusz@studio-a.test');
select is(public.save_layout(jsonb_build_array(tests.fa(), tests.cab('{"id": "F-Z", "prefix": "Z"}'),
            tests.cab('{"id": "F-AZ", "prefix": "AZ", "label": "Szafa AZ", "x": 1.5}')), 2, tests.op(2))->>'ok', 'true',
  'prefix: AA ≤ AZ, two-letter prefix accepted');
select is(public.save_layout(jsonb_build_array(tests.fa(), tests.cab('{"id": "F-Z", "prefix": "Z"}'),
            tests.cab('{"id": "F-AZ", "prefix": "AZ", "label": "Szafa AZ", "x": 1.5}'),
            tests.cab('{"id": "F-Y", "prefix": "Y", "label": "Szafa Y", "x": 0.5}')), 3, tests.op(3)),
  '{"ok": false, "error": "INVALID_LAYOUT"}'::jsonb, 'prefix: Y sorts before BA (shorter first) → rejected');
select tests.logout();
select is((select next_fixture_prefix from rooms where workspace_id = :wsa), 'BA', 'prefix: after AZ comes BA');
select is((select min(label) from slots where workspace_id = :wsa and fixture_id = 'F-AZ'), 'AZ·1·1', 'prefix: AZ slot label');
rollback to savepoint s;

-- ===== strażnik kształtu modułów → INVALID_LAYOUT =====
savepoint s;
select tests.login_as('mateusz@studio-a.test');
select is(public.save_layout(jsonb_build_array(tests.fa(), tests.cab('{"id": "F-b", "prefix": "b"}')), 1, tests.op(1)),
  '{"ok": false, "error": "INVALID_LAYOUT"}'::jsonb, 'shape: lowercase prefix');
select is(public.save_layout(jsonb_build_array(tests.fa(), tests.cab('{"prefix": ["B"]}')), 1, tests.op(2)),
  '{"ok": false, "error": "INVALID_LAYOUT"}'::jsonb, 'shape: prefix not a string');
select is(public.save_layout(jsonb_build_array(tests.fa(), tests.cab('{"type": "sofa"}')), 1, tests.op(3)),
  '{"ok": false, "error": "INVALID_LAYOUT"}'::jsonb, 'shape: unknown type sofa');
select is(public.save_layout(jsonb_build_array(tests.fa(), tests.cab('{"type": "toString"}')), 1, tests.op(4)),
  '{"ok": false, "error": "INVALID_LAYOUT"}'::jsonb, 'shape: unknown type toString');
select is(public.save_layout(jsonb_build_array(tests.fa(), tests.cab('{"rotation": 45}')), 1, tests.op(5)),
  '{"ok": false, "error": "INVALID_LAYOUT"}'::jsonb, 'shape: rotation 45');
select is(public.save_layout(jsonb_build_array(tests.fa(), tests.cab('{"rotation": "90"}')), 1, tests.op(6)),
  '{"ok": false, "error": "INVALID_LAYOUT"}'::jsonb, 'shape: rotation as a string');
-- JSON has no NaN/Infinity: JSON.stringify turns them into null
select is(public.save_layout(jsonb_build_array(tests.fa(), tests.cab('{"x": null}')), 1, tests.op(7)),
  '{"ok": false, "error": "INVALID_LAYOUT"}'::jsonb, 'shape: x null (NaN)');
select is(public.save_layout(jsonb_build_array(tests.fa(), tests.cab('{"z": null}')), 1, tests.op(8)),
  '{"ok": false, "error": "INVALID_LAYOUT"}'::jsonb, 'shape: z null (Infinity)');
select is(public.save_layout(jsonb_build_array(tests.fa(), tests.cab('{"x": "2.5"}')), 1, tests.op(9)),
  '{"ok": false, "error": "INVALID_LAYOUT"}'::jsonb, 'shape: x as a string');
select is(public.save_layout(jsonb_build_array(tests.fa(), tests.cab('{"x": 2.6}')), 1, tests.op(10)),
  '{"ok": false, "error": "INVALID_LAYOUT"}'::jsonb, 'shape: x off the grid');
select is(public.save_layout(jsonb_build_array(tests.fa(), tests.cab('{"z": 0.5}')), 1, tests.op(11)),
  '{"ok": false, "error": "INVALID_LAYOUT"}'::jsonb, 'shape: z off the grid (0.5 m deep cabinet centred on a grid line)');
select is(public.save_layout(jsonb_build_array(tests.fa(), tests.cab('{"label": 5}')), 1, tests.op(12)),
  '{"ok": false, "error": "INVALID_LAYOUT"}'::jsonb, 'shape: label not a string');
select is(public.save_layout(jsonb_build_array(tests.fa(), tests.cab() - 'label'), 1, tests.op(13)),
  '{"ok": false, "error": "INVALID_LAYOUT"}'::jsonb, 'shape: label missing');
select is(public.save_layout(jsonb_build_array(tests.fa(), tests.cab('{"id": 7}')), 1, tests.op(14)),
  '{"ok": false, "error": "INVALID_LAYOUT"}'::jsonb, 'shape: id not a string');
select is(public.save_layout(jsonb_build_array(tests.fa(), '"F-B"'::jsonb), 1, tests.op(15)),
  '{"ok": false, "error": "INVALID_LAYOUT"}'::jsonb, 'shape: element not an object');
select is(public.save_layout('{"0": {}}'::jsonb, 1, tests.op(16)),
  '{"ok": false, "error": "INVALID_LAYOUT"}'::jsonb, 'shape: fixtures not an array');
select is(public.save_layout(null, 1, tests.op(17)),
  '{"ok": false, "error": "INVALID_LAYOUT"}'::jsonb, 'shape: fixtures null');
select is(public.save_layout(jsonb_build_array(tests.fa(), tests.cab('{"x": 1e400}')), 1, tests.op(18)),
  '{"ok": false, "error": "INVALID_LAYOUT", "issues": [{"code": "OUT_OF_ROOM", "fixtureId": "F-B"}]}'::jsonb,
  'shape: huge on-grid number is a valid shape but out of the room');
select tests.logout();
select is(tests.layout_a(), :'layout_a0'::jsonb, 'shape: rejections change nothing');
select is((select count(*)::int from activity_events where workspace_id = :wsa), 0, 'shape: rejections write no event');
rollback to savepoint s;

-- kilka nowych modułów w jednym zapisie dostaje kolejne prefiksy
savepoint s;
select tests.login_as('mateusz@studio-a.test');
select is(public.save_layout(jsonb_build_array(tests.fa(),
            tests.cab('{"x": 0.5, "z": -2.75}'),
            tests.cab('{"id": "F-C", "prefix": "C", "label": "Szafa C", "x": 1.5, "z": -2.75}'),
            tests.cab('{"id": "F-D", "prefix": "D", "label": "Szafa D", "x": 2.5, "z": -2.75}')), 1, tests.op(1)),
  '{"ok": true, "layout_version": 2}'::jsonb, 'multi: ok');
select tests.logout();
select is((select next_fixture_prefix from rooms where workspace_id = :wsa), 'E', 'multi: next prefix E');
select is((select payload from activity_events where workspace_id = :wsa),
  '{"added": ["F-B", "F-C", "F-D"], "removed": [], "moved": [], "renamed": []}'::jsonb, 'multi: payload');
select results_eq(
  $$ select fixture_id, count(*)::int, min(id) from slots where workspace_id = '11111111-1111-1111-1111-111111111111' and fixture_id <> 'F-A'
     group by fixture_id order by fixture_id $$,
  $$ values ('F-B', 8, 'B-1-1'), ('F-C', 8, 'C-1-1'), ('F-D', 8, 'D-1-1') $$,
  'multi: 8 slots each');
rollback to savepoint s;

-- zapis bez zmian → ok, bez zdarzenia i nowej wersji
savepoint s;
select tests.login_as('mateusz@studio-a.test');
select is(public.save_layout(jsonb_build_array(tests.fa('{"x": -1.0, "z": -2.750}')), 1, tests.op(1)), '{"ok": true, "layout_version": 1}'::jsonb,
  'no-op: ok, same version (numbers compared by value)');
select tests.logout();
select is(tests.layout_a(), :'layout_a0'::jsonb, 'no-op: state unchanged');
select is((select count(*)::int from activity_events where workspace_id = :wsa), 0, 'no-op: no event');
-- a no-op does not consume the operation id
select tests.login_as('mateusz@studio-a.test');
select is(public.save_layout(jsonb_build_array(tests.fa('{"x": 1}')), 1, tests.op(1)), '{"ok": true, "layout_version": 2}'::jsonb,
  'no-op: operation id still usable');
select tests.logout();
rollback to savepoint s;

-- zmiana samej nazwy trafia do renamed (porównanie po przycięciu)
savepoint s;
select tests.login_as('mateusz@studio-a.test');
select is(public.save_layout(jsonb_build_array(tests.fa('{"label": " REGAŁ A "}')), 1, tests.op(1)), '{"ok": true, "layout_version": 1}'::jsonb,
  'rename: same label after trim is a no-op');
select is(public.save_layout(jsonb_build_array(tests.fa('{"label": " Regał główny "}')), 1, tests.op(2)), '{"ok": true, "layout_version": 2}'::jsonb,
  'rename: ok');
select tests.logout();
select is((select label from fixtures where workspace_id = :wsa and id = 'F-A'), 'Regał główny', 'rename: label stored trimmed');
select is((select payload from activity_events where workspace_id = :wsa), '{"added": [], "removed": [], "moved": [], "renamed": ["F-A"]}'::jsonb,
  'rename: payload');
select is((select count(*)::int from activity_events where workspace_id = :wsa), 1, 'rename: one event');
rollback to savepoint s;

-- nowy moduł z etykietą do przycięcia jest zapisany przycięty
savepoint s;
select tests.login_as('mateusz@studio-a.test');
select is(public.save_layout(jsonb_build_array(tests.fa(), tests.cab('{"label": "  Szafa B \t"}')), 1, tests.op(1))->>'ok', 'true', 'trim: ok');
select tests.logout();
select is((select label from fixtures where workspace_id = :wsa and id = 'F-B'), 'Szafa B', 'trim: new label stored trimmed');
rollback to savepoint s;

-- ===== RPC: membership, input, workspaces =====

-- Zosia (bez organizacji) → NOT_MEMBER, brak operation_id → INVALID_INPUT
savepoint s;
select tests.login_as('zosia@nowa.test');
select is(public.save_layout(jsonb_build_array(tests.fa()), 1, tests.op(1)), '{"ok": false, "error": "NOT_MEMBER"}'::jsonb, 'rpc: Zosia → NOT_MEMBER');
select tests.logout();
select tests.login_as('mateusz@studio-a.test');
select is(public.save_layout(jsonb_build_array(tests.fa()), 1, null), '{"ok": false, "error": "INVALID_INPUT"}'::jsonb, 'rpc: null operation id → INVALID_INPUT');
select tests.logout();
rollback to savepoint s;

-- anon nie może wywołać save_layout
select is(has_function_privilege('anon', 'public.save_layout(jsonb, int, uuid)', 'execute'), false, 'rpc: anon cannot execute');
select is(has_function_privilege('authenticated', 'public.save_layout(jsonb, int, uuid)', 'execute'), true, 'rpc: authenticated can execute');

-- Ania zapisuje swój układ: Studio A bez zmian
savepoint s;
select tests.login_as('ania@studio-b.test');
select is(public.save_layout(jsonb_build_array(
    '{"id": "F-A", "type": "cabinet", "prefix": "A", "label": "SZAFA A", "x": -0.5, "z": -2.75, "rotation": 0}'::jsonb,
    '{"id": "F-B", "type": "stand_box", "prefix": "B", "label": "BOX B", "x": 3.5, "z": 2.75, "rotation": 0}'::jsonb,
    tests.cab('{"id": "F-C", "prefix": "C", "label": "Szafa C"}')), 1, tests.op(1)), '{"ok": true, "layout_version": 2}'::jsonb, 'isolation: Ania saves Studio B with a new F-C');
select tests.logout();
select is(tests.layout_a(), :'layout_a0'::jsonb, 'isolation: Studio A unchanged (version, fixtures, slots)');
select is((select count(*)::int from slots where workspace_id = :wsb and fixture_id = 'F-C'), 8, 'isolation: F-C slots created in Studio B');
select is((select count(*)::int from activity_events where workspace_id = :wsa), 0, 'isolation: no event in Studio A');
select is((select count(*)::int from activity_events where workspace_id = :wsb and action = 'LAYOUT_SAVED'), 1, 'isolation: event in Studio B');
rollback to savepoint s;

-- Ania wysyła układ Studia A: jej F-A to szafa, więc to zmiana typu → INVALID_LAYOUT; nic się nie zmienia nigdzie
savepoint s;
select tests.login_as('ania@studio-b.test');
select is(public.save_layout(jsonb_build_array(tests.fa()), 1, tests.op(1)), '{"ok": false, "error": "INVALID_LAYOUT"}'::jsonb,
  'isolation: Studio A fixtures sent by Ania → INVALID_LAYOUT');
-- removing her own F-A reports only Studio B assets
select is(public.save_layout('[]'::jsonb, 1, tests.op(2)),
  '{"ok": false, "error": "INVALID_LAYOUT", "issues": [{"code": "REMOVED_WITH_ASSETS", "fixtureId": "F-A", "assetIds": ["bbbbbbbb-0000-0000-0000-000000000001"]}, {"code": "REMOVED_WITH_ASSETS", "fixtureId": "F-B", "assetIds": ["bbbbbbbb-0000-0000-0000-000000000002"]}]}'::jsonb,
  'isolation: REMOVED_WITH_ASSETS lists only Studio B assets');
select tests.logout();
select is(tests.layout_a(), :'layout_a0'::jsonb, 'isolation: Studio A still unchanged');
select is((select layout_version from rooms where workspace_id = :wsb), 1, 'isolation: Studio B unchanged');
rollback to savepoint s;

-- operation_id z innego workspace nie jest duplikatem
savepoint s;
select tests.login_as('mateusz@studio-a.test');
select public.save_layout(jsonb_build_array(tests.fa(), tests.cab()), 1, tests.op(1));
select tests.logout();
select tests.login_as('ania@studio-b.test');
select is(public.save_layout(jsonb_build_array(
    '{"id": "F-A", "type": "cabinet", "prefix": "A", "label": "SZAFA A", "x": -0.5, "z": -2.75, "rotation": 0}'::jsonb,
    '{"id": "F-B", "type": "stand_box", "prefix": "B", "label": "BOX B", "x": 3.5, "z": 2.75, "rotation": 0}'::jsonb,
    tests.cab('{"id": "F-C", "prefix": "C", "label": "Szafa C"}')), 1, tests.op(1)), '{"ok": true, "layout_version": 2}'::jsonb, 'isolation: same operation id in another workspace is not a duplicate');
select tests.logout();
rollback to savepoint s;

-- ===== usunięcie modułu, do którego odnoszą się zakończone wypożyczenia =====
-- loans.return_slot_id is history only; removing the slot clears it (FK on delete set null), the RETURN event keeps slotId.
savepoint s;
select tests.login_as('mateusz@studio-a.test');
select public.save_layout(jsonb_build_array(tests.fa(), tests.cab()), 1, tests.op(1));
select public.checkout_asset(:a3, tests.op(2));
select public.return_asset(:a3, 'OK', null, 'B-1-1', tests.op(3));
select public.checkout_asset(:a3, tests.op(4));
select public.return_asset(:a3, 'OK', null, null, tests.op(5));
select is((select last_slot_id from assets where id = :a3), 'A-1-3', 'history: GR-0003 back home');
select is(public.save_layout(jsonb_build_array(tests.fa()), 2, tests.op(6)), '{"ok": true, "layout_version": 3}'::jsonb,
  'history: F-B referenced only by a finished loan can be removed');
select tests.logout();
select is((select count(*)::int from loans where asset_id = :a3 and return_slot_id is null), 1, 'history: that loan''s return_slot_id cleared');
select is((select count(*)::int from loans where asset_id = :a3 and return_slot_id = 'A-1-3'), 1, 'history: other loan kept');
select is((select payload->>'slotId' from activity_events where operation_id = tests.op(3)::text), 'B-1-1', 'history: RETURN event keeps slotId');
rollback to savepoint s;

-- last test outside a savepoint: pgTAP's test counter lives in a table, so a trailing rollback would hide tests from finish()
select is(tests.layout_a(), :'layout_a0'::jsonb, 'end: Studio A layout back to the seed');

select * from finish();
rollback;
