begin;
\set helpers_included 1
\ir _helpers.sql
select plan(74);

-- P3b: hanger fixture, light stand category, slot mount rule (SLOT_MOUNT_MISMATCH) and the hanger wall rule (NOT_ON_WALL).
-- Server-side port of the Task 2 domain tests (catalog.test.ts, rules.test.ts, layout.test.ts, mounts.test.ts).

create function tests.op(n int) returns uuid language sql immutable as
  $$ select ('00000000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid $$;
create function tests.fa(p_over jsonb default '{}') returns jsonb language sql immutable as
  $$ select '{"id": "F-A", "type": "shelf", "prefix": "A", "label": "REGAŁ A", "x": -1, "z": -2.75, "rotation": 0}'::jsonb || p_over $$;
-- hanger on the back wall, as in the domain tests (x 0.5..2, z -3..-2.7)
create function tests.fh(p_over jsonb default '{}') returns jsonb language sql immutable as
  $$ select '{"id": "F-H", "type": "hanger", "prefix": "H", "label": "WIESZAK H", "x": 1.25, "z": -2.85, "rotation": 0}'::jsonb || p_over $$;
grant execute on function tests.op(int), tests.fa(jsonb), tests.fh(jsonb) to authenticated;

\set a1 '''aaaaaaaa-0000-0000-0000-000000000001'''
\set a2 '''aaaaaaaa-0000-0000-0000-000000000002'''
\set st '''dddddddd-0000-0000-0000-000000000009'''
\set wsa '''11111111-1111-1111-1111-111111111111'''
\set wsb '''22222222-2222-2222-2222-222222222222'''

-- ===== catalogue: hanger type, light_stand category, slot_mount =====
select results_eq(
  'select type, width, depth, height, levels, slots_per_level, mount from public.fixture_types order by type',
  $$ values ('cabinet', 1::numeric, 0.5::numeric, 2.0::numeric, 4, 2, 'shelf'), ('case', 1, 0.5, 0.35, 1, 2, 'shelf'),
            ('hanger', 1.5, 0.3, 2.0, 1, 6, 'hook'), ('pegboard', 1.2, 0.2, 1.85, 2, 4, 'peg'),
            ('shelf', 2, 0.5, 2.1, 3, 3, 'shelf'), ('stand_box', 1, 0.5, 0.8, 2, 4, 'stand'), ('table', 1.5, 1, 0.75, 1, 3, 'shelf') $$,
  'fixture_types: hanger 1.5 × 0.3 × 2.0, 1 level × 6 slots, mount hook; pegboard peg; stand_box stand; the rest shelf');
select is(has_function_privilege('anon', 'public.slot_mount(uuid, text)', 'execute'), false, 'slot_mount: anon cannot execute');
select is(has_function_privilege('authenticated', 'public.slot_mount(uuid, text)', 'execute'), false,
  'slot_mount: authenticated cannot execute (internal helper)');
select is((select prosecdef and proconfig @> array['search_path=""'] from pg_proc where oid = 'public.slot_mount(uuid, text)'::regprocedure),
  true, 'slot_mount: security definer, search_path empty');
select is(public.slot_mount(:wsa, 'A-2-1'), 'shelf', 'slot_mount: seed shelf slot → shelf');
select is(public.slot_mount(:wsa, 'Z-9-9'), null, 'slot_mount: unknown slot → null');
-- existing data untouched: every seed slot is a shelf, seed categories unchanged
select is((select count(*)::int from public.slots s where public.slot_mount(s.workspace_id, s.id) is distinct from 'shelf'), 8,
  'seed: every existing slot is a shelf slot except the 8 stand-box slots of Studio B');
select results_eq('select asset_code, category from public.assets order by workspace_id, asset_code',
  $$ values ('GR-0001', 'camera'), ('GR-0002', 'lens'), ('GR-0003', 'microphone'),
            ('GR-0001', 'wireless'), ('GR-0002', 'tripod'), ('GR-0001', 'light') $$, 'seed: asset categories unchanged');

-- ===== save_layout: hanger on a wall (port of layout.test.ts „wieszak (NOT_ON_WALL)”) =====
savepoint s;
select tests.login_as('mateusz@studio-a.test');
select is(public.save_layout(jsonb_build_array(tests.fa(), tests.fh()), 1, tests.op(1)), '{"ok": true, "layout_version": 2}'::jsonb,
  'save_layout: hanger on the back wall (rotation 0) → ok');
select tests.logout();
select results_eq($$ select id, label, level, slot_index from public.slots where workspace_id = '11111111-1111-1111-1111-111111111111'
                    and fixture_id = 'F-H' order by slot_index $$,
  $$ values ('H-1-1', 'H·1·1', 1, 1), ('H-1-2', 'H·1·2', 1, 2), ('H-1-3', 'H·1·3', 1, 3),
            ('H-1-4', 'H·1·4', 1, 4), ('H-1-5', 'H·1·5', 1, 5), ('H-1-6', 'H·1·6', 1, 6) $$,
  'save_layout: hanger gets 6 slots on level 1');
select is(public.slot_mount(:wsa, 'H-1-3'), 'hook', 'slot_mount: hanger slot → hook');
rollback to savepoint s;

savepoint s;
select tests.login_as('mateusz@studio-a.test');
select is(public.save_layout(jsonb_build_array(tests.fa(), tests.fh('{"rotation": 90, "x": -3.85, "z": 0.25}')), 1, tests.op(1)),
  '{"ok": true, "layout_version": 2}'::jsonb, 'save_layout: hanger on the left wall (rotation 90) → ok');
select tests.logout();
rollback to savepoint s;

savepoint s;
select tests.login_as('mateusz@studio-a.test');
select is(public.save_layout(jsonb_build_array(tests.fa(), tests.fh('{"z": 0.15}')), 1, tests.op(1)),
  '{"ok": false, "error": "INVALID_LAYOUT", "issues": [{"code": "NOT_ON_WALL", "fixtureId": "F-H"}]}'::jsonb,
  'save_layout: hanger in the middle of the room → NOT_ON_WALL');
select is(public.save_layout(jsonb_build_array(tests.fa(), tests.fh('{"rotation": 180}')), 1, tests.op(2)),
  '{"ok": false, "error": "INVALID_LAYOUT", "issues": [{"code": "NOT_ON_WALL", "fixtureId": "F-H"}]}'::jsonb,
  'save_layout: hanger at the back wall but rotation 180 → NOT_ON_WALL');
select is(public.save_layout(jsonb_build_array(tests.fa(), tests.fh('{"rotation": 270, "x": -3.85, "z": 0.25}')), 1, tests.op(3)),
  '{"ok": false, "error": "INVALID_LAYOUT", "issues": [{"code": "NOT_ON_WALL", "fixtureId": "F-H"}]}'::jsonb,
  'save_layout: hanger at the left wall but rotation 270 → NOT_ON_WALL');
select is(public.save_layout(jsonb_build_array(tests.fa(), tests.fh('{"rotation": 90, "x": -3.35, "z": 0.25}')), 1, tests.op(4)),
  '{"ok": false, "error": "INVALID_LAYOUT", "issues": [{"code": "NOT_ON_WALL", "fixtureId": "F-H"}]}'::jsonb,
  'save_layout: rotation 90 half a metre off the left wall → NOT_ON_WALL');
select is(public.save_layout(jsonb_build_array(tests.fa(), tests.fh('{"z": 2.65}')), 1, tests.op(5)),
  '{"ok": false, "error": "INVALID_LAYOUT", "issues": [{"code": "NOT_ON_WALL", "fixtureId": "F-H"}]}'::jsonb,
  'save_layout: rotation 0 by the front wall → NOT_ON_WALL');
-- order for one fixture: OUT_OF_ROOM → NOT_ON_WALL → EMPTY_NAME
select is(public.save_layout(jsonb_build_array(tests.fa(), tests.fh('{"z": 3.15, "label": " "}')), 1, tests.op(6)),
  '{"ok": false, "error": "INVALID_LAYOUT", "issues": [{"code": "OUT_OF_ROOM", "fixtureId": "F-H"}, {"code": "NOT_ON_WALL", "fixtureId": "F-H"}, {"code": "EMPTY_NAME", "fixtureId": "F-H"}]}'::jsonb,
  'save_layout: issue order OUT_OF_ROOM → NOT_ON_WALL → EMPTY_NAME');
-- NOT_ON_WALL is per fixture, before the pair checks (OVERLAP): hanger in the middle overlapping a cabinet
select is(public.save_layout(jsonb_build_array(tests.fa(),
    tests.fh('{"z": 0.15}'),
    '{"id": "F-B", "type": "cabinet", "prefix": "B", "label": "Szafa B", "x": 1, "z": 0.25, "rotation": 0}'::jsonb), 1, tests.op(7)),
  '{"ok": false, "error": "INVALID_LAYOUT", "issues": [{"code": "NOT_ON_WALL", "fixtureId": "F-H"}, {"code": "OVERLAP", "fixtureIds": ["F-H", "F-B"]}]}'::jsonb,
  'save_layout: NOT_ON_WALL comes before OVERLAP');
-- other types are never NOT_ON_WALL (a cabinet in the middle of the room is fine)
select is(public.save_layout(jsonb_build_array(tests.fa(),
    '{"id": "F-B", "type": "cabinet", "prefix": "B", "label": "Szafa B", "x": 2.25, "z": 0.5, "rotation": 270}'::jsonb), 1, tests.op(8)),
  '{"ok": true, "layout_version": 2}'::jsonb, 'save_layout: floor fixtures have no wall rule');
select tests.logout();
rollback to savepoint s;

-- a member still cannot save a layout with a hanger
savepoint s;
select tests.login_as('piotrek@studio-a.test');
select is(public.save_layout(jsonb_build_array(tests.fa(), tests.fh()), 1, tests.op(1)), '{"ok": false, "error": "NOT_ADMIN"}'::jsonb,
  'save_layout: member → NOT_ADMIN');
select tests.logout();
rollback to savepoint s;

-- ===== setup for the catalog / return cases: Studio A gets hanger F-H (as the domain's withHanger) =====
-- F-H on the back wall, slots H-1-1…H-1-6, light stand GR-0009 on H-1-1; layout version 2, next prefix I.
insert into public.fixtures (workspace_id, id, type, prefix, label, x, z, rotation)
  values (:wsa, 'F-H', 'hanger', 'H', 'WIESZAK H', 1.25, -2.85, 0);
insert into public.slots (workspace_id, id, fixture_id, label, level, slot_index)
  select :wsa, 'H-1-' || i, 'F-H', 'H·1·' || i, 1, i from generate_series(1, 6) as i;
update public.rooms set layout_version = 2, next_fixture_prefix = 'I' where workspace_id = :wsa;
insert into public.assets (id, workspace_id, asset_code, name, category, home_slot_id, last_slot_id)
  values (:st, :wsa, 'GR-0009', 'Manfrotto 1004', 'light_stand', 'H-1-1', 'H-1-1');
update public.workspaces set next_asset_number = 10 where id = :wsa;

-- ===== create_asset (port of catalog.test.ts „createAsset”) =====
savepoint s;
select tests.login_as('mateusz@studio-a.test');
select is((public.create_asset('Statyw', 'light_stand', null, 'H-1-2', tests.op(1)))->>'ok', 'true', 'create: light stand on a hook → ok');
select tests.logout();
select is((select category || '@' || home_slot_id || '/' || last_slot_id from public.assets where workspace_id = :wsa and asset_code = 'GR-0010'),
  'light_stand@H-1-2/H-1-2', 'create: light stand stored on H-1-2');
rollback to savepoint s;

savepoint s;
select tests.login_as('mateusz@studio-a.test');
select is(public.create_asset('Statyw', 'light_stand', null, 'A-3-1', tests.op(1)), '{"ok": false, "error": "SLOT_MOUNT_MISMATCH"}'::jsonb,
  'create: light stand on a free shelf → SLOT_MOUNT_MISMATCH');
select is(public.create_asset('Kamera', 'camera', null, 'H-1-2', tests.op(2)), '{"ok": false, "error": "SLOT_MOUNT_MISMATCH"}'::jsonb,
  'create: camera on a free hook → SLOT_MOUNT_MISMATCH');
-- order UNKNOWN_SLOT → SLOT_MOUNT_MISMATCH → SLOT_OCCUPIED
select is(public.create_asset('X', 'light_stand', null, 'Z-9-9', tests.op(3)), '{"ok": false, "error": "UNKNOWN_SLOT"}'::jsonb,
  'create: unknown slot → UNKNOWN_SLOT');
select is(public.create_asset('X', 'light_stand', null, 'A-2-1', tests.op(4)), '{"ok": false, "error": "SLOT_MOUNT_MISMATCH"}'::jsonb,
  'create: occupied shelf slot for a light stand → SLOT_MOUNT_MISMATCH (mount before occupancy)');
select is(public.create_asset('X', 'light_stand', null, 'H-1-1', tests.op(5)), '{"ok": false, "error": "SLOT_OCCUPIED"}'::jsonb,
  'create: occupied hook for a light stand → SLOT_OCCUPIED');
-- checks before the slot block keep their order
select is(public.create_asset('  ', 'light_stand', null, 'A-3-1', tests.op(6)), '{"ok": false, "error": "EMPTY_NAME"}'::jsonb,
  'create: EMPTY_NAME before SLOT_MOUNT_MISMATCH');
select is(public.create_asset('X', 'stand', null, 'H-1-2', tests.op(7)), '{"ok": false, "error": "INVALID_INPUT"}'::jsonb,
  'create: unknown category → INVALID_INPUT');
select tests.logout();
select is((select count(*)::int from public.assets where workspace_id = :wsa), 4, 'create: failed calls add nothing');
select is((select next_asset_number from public.workspaces where id = :wsa), 10, 'create: failed calls keep the counter');
rollback to savepoint s;

-- permissions unchanged: member → NOT_ADMIN; another workspace does not see Studio A's hooks
savepoint s;
select tests.login_as('piotrek@studio-a.test');
select is(public.create_asset('Statyw', 'light_stand', null, 'H-1-2', tests.op(1)), '{"ok": false, "error": "NOT_ADMIN"}'::jsonb,
  'create: member → NOT_ADMIN');
select tests.logout();
select tests.login_as('ania@studio-b.test');
select is(public.create_asset('Statyw', 'light_stand', null, 'H-1-2', tests.op(2)), '{"ok": false, "error": "UNKNOWN_SLOT"}'::jsonb,
  'create: Studio B admin cannot use Studio A hooks → UNKNOWN_SLOT');
select tests.logout();
rollback to savepoint s;

-- ===== update_asset (port of catalog.test.ts „updateAsset”) =====
select to_jsonb(a) as a1_0 from public.assets a where id = :a1 \gset
select to_jsonb(a) as st_0 from public.assets a where id = :st \gset

savepoint s;
select tests.login_as('mateusz@studio-a.test');
-- category change keeping the home slot
select is(public.update_asset(:a1, '{"category": "light_stand"}'::jsonb, tests.op(1)), '{"ok": false, "error": "SLOT_MOUNT_MISMATCH"}'::jsonb,
  'update: camera → light stand on its shelf → SLOT_MOUNT_MISMATCH');
select is(public.update_asset(:a1, '{"category": "light_stand", "homeSlotId": "A-2-1"}'::jsonb, tests.op(2)),
  '{"ok": false, "error": "SLOT_MOUNT_MISMATCH"}'::jsonb, 'update: same with the unchanged home slot sent (as the form does) → SLOT_MOUNT_MISMATCH');
select is(public.update_asset(:st, '{"category": "camera"}'::jsonb, tests.op(3)), '{"ok": false, "error": "SLOT_MOUNT_MISMATCH"}'::jsonb,
  'update: light stand → camera on its hook → SLOT_MOUNT_MISMATCH');
-- moving checks the effective category; order UNKNOWN_SLOT → SLOT_MOUNT_MISMATCH → SLOT_OCCUPIED
select is(public.update_asset(:a1, '{"homeSlotId": "H-1-2"}'::jsonb, tests.op(4)), '{"ok": false, "error": "SLOT_MOUNT_MISMATCH"}'::jsonb,
  'update: camera moved to a hook → SLOT_MOUNT_MISMATCH');
select is(public.update_asset(:a1, '{"category": "light_stand", "homeSlotId": "Z-9-9"}'::jsonb, tests.op(5)),
  '{"ok": false, "error": "UNKNOWN_SLOT"}'::jsonb, 'update: unknown slot → UNKNOWN_SLOT');
select is(public.update_asset(:a1, '{"category": "light_stand", "homeSlotId": "A-2-2"}'::jsonb, tests.op(6)),
  '{"ok": false, "error": "SLOT_MOUNT_MISMATCH"}'::jsonb, 'update: light stand to an occupied shelf → SLOT_MOUNT_MISMATCH (mount before occupancy)');
select is(public.update_asset(:a1, '{"category": "light_stand", "homeSlotId": "H-1-1"}'::jsonb, tests.op(7)),
  '{"ok": false, "error": "SLOT_OCCUPIED"}'::jsonb, 'update: light stand to an occupied hook → SLOT_OCCUPIED');
-- earlier checks keep their order
select is(public.update_asset(:a1, '{"name": " ", "category": "light_stand"}'::jsonb, tests.op(8)),
  '{"ok": false, "error": "EMPTY_NAME"}'::jsonb, 'update: EMPTY_NAME before SLOT_MOUNT_MISMATCH');
select is(public.update_asset(:a1, '{"category": "stand"}'::jsonb, tests.op(9)),
  '{"ok": false, "error": "INVALID_INPUT"}'::jsonb, 'update: unknown category → INVALID_INPUT');
select tests.logout();
select is((select to_jsonb(a) from public.assets a where id = :a1), :'a1_0'::jsonb, 'update: failed calls leave GR-0001 untouched');
select is((select to_jsonb(a) from public.assets a where id = :st), :'st_0'::jsonb, 'update: failed calls leave GR-0009 untouched');
select is((select count(*)::int from public.activity_events where workspace_id = :wsa and action = 'ASSET_UPDATED'), 0,
  'update: failed calls write no event');
rollback to savepoint s;

savepoint s;
select tests.login_as('mateusz@studio-a.test');
select is(public.update_asset(:a1, '{"category": "light_stand", "homeSlotId": "H-1-3"}'::jsonb, tests.op(1)), '{"ok": true}'::jsonb,
  'update: category change together with a move to a free hook → ok');
select is(public.update_asset(:st, '{"category": "accessory", "homeSlotId": "A-3-1"}'::jsonb, tests.op(2)), '{"ok": true}'::jsonb,
  'update: light stand → accessory moved to a free shelf → ok');
select is(public.update_asset(:a2, '{"category": "battery"}'::jsonb, tests.op(3)), '{"ok": true}'::jsonb,
  'update: category change within shelf kinds → ok');
select tests.logout();
select is((select category || '@' || home_slot_id || '/' || last_slot_id from public.assets where id = :a1),
  'light_stand@H-1-3/H-1-3', 'update: GR-0001 now a light stand on H-1-3');
select is((select category || '@' || home_slot_id from public.assets where id = :st), 'accessory@A-3-1', 'update: GR-0009 now an accessory on A-3-1');
rollback to savepoint s;

-- a second stand on H-1-2 makes that hook occupied
savepoint s;
select tests.login_as('mateusz@studio-a.test');
select is((public.create_asset('S2', 'light_stand', null, 'H-1-2', tests.op(1)))->>'ok', 'true', 'update setup: second stand on H-1-2');
select is(public.update_asset(:a1, '{"category": "light_stand", "homeSlotId": "H-1-2"}'::jsonb, tests.op(2)),
  '{"ok": false, "error": "SLOT_OCCUPIED"}'::jsonb, 'update: light stand to a hook taken by another stand → SLOT_OCCUPIED');
select tests.logout();
rollback to savepoint s;

-- category change of a checked-out asset is checked against its home only (no last_slot_id check)
savepoint s;
select tests.login_as('piotrek@studio-a.test');
select is((public.checkout_asset(:a1, tests.op(1)))->>'ok', 'true', 'update setup: GR-0001 checked out');
select tests.logout();
select tests.login_as('mateusz@studio-a.test');
select is(public.update_asset(:a1, '{"category": "light_stand"}'::jsonb, tests.op(2)), '{"ok": false, "error": "SLOT_MOUNT_MISMATCH"}'::jsonb,
  'update: checked-out camera → light stand on its shelf → SLOT_MOUNT_MISMATCH');
select is(public.update_asset(:a1, '{"category": "light_stand", "homeSlotId": "H-1-5"}'::jsonb, tests.op(3)), '{"ok": true}'::jsonb,
  'update: checked-out camera → light stand moved to a hook → ok');
select tests.logout();
select is((select category || '@' || home_slot_id || '/' || coalesce(last_slot_id, '-') from public.assets where id = :a1),
  'light_stand@H-1-5/-', 'update: checked-out asset moved home only (last slot stays empty until the return)');
rollback to savepoint s;

savepoint s;
select tests.login_as('piotrek@studio-a.test');
select is(public.update_asset(:st, '{"category": "camera"}'::jsonb, tests.op(1)), '{"ok": false, "error": "NOT_ADMIN"}'::jsonb,
  'update: member → NOT_ADMIN');
select tests.logout();
rollback to savepoint s;

-- ===== return_asset (port of rules.test.ts) =====
savepoint s;
select tests.login_as('piotrek@studio-a.test');
select is((public.checkout_asset(:a1, tests.op(1)))->>'ok', 'true', 'return setup: GR-0001 checked out');
select is((public.checkout_asset(:st, tests.op(2)))->>'ok', 'true', 'return setup: GR-0009 checked out');
select is(public.return_asset(:a1, 'OK', null, 'H-1-2', tests.op(3)), '{"ok": false, "error": "SLOT_CHANGE_REQUIRES_ADMIN"}'::jsonb,
  'return: member to a hook → SLOT_CHANGE_REQUIRES_ADMIN (before the mount check)');
select tests.logout();
select tests.login_as('mateusz@studio-a.test');
select is(public.return_asset(:a1, 'OK', null, 'H-1-2', tests.op(4)), '{"ok": false, "error": "SLOT_MOUNT_MISMATCH"}'::jsonb,
  'return: admin returns a camera to a free hook → SLOT_MOUNT_MISMATCH');
select is(public.return_asset(:a1, 'OK', null, 'H-1-1', tests.op(5)), '{"ok": false, "error": "SLOT_MOUNT_MISMATCH"}'::jsonb,
  'return: camera to a hook whose stand is out → SLOT_MOUNT_MISMATCH (mount before occupancy)');
select is(public.return_asset(:a1, 'OK', null, 'Z-9-9', tests.op(6)), '{"ok": false, "error": "UNKNOWN_SLOT"}'::jsonb,
  'return: unknown slot → UNKNOWN_SLOT');
select is(public.return_asset(:st, 'OK', null, 'A-3-1', tests.op(7)), '{"ok": false, "error": "SLOT_MOUNT_MISMATCH"}'::jsonb,
  'return: admin returns a light stand to a free shelf → SLOT_MOUNT_MISMATCH');
select is(public.return_asset(:st, 'OK', null, 'A-2-2', tests.op(8)), '{"ok": false, "error": "SLOT_MOUNT_MISMATCH"}'::jsonb,
  'return: light stand to an occupied shelf → SLOT_MOUNT_MISMATCH (mount before occupancy)');
select is((select count(*)::int from public.loans where workspace_id = :wsa and returned_at is null), 2, 'return: failed calls keep both loans open');
select is(public.return_asset(:st, 'OK', null, 'H-1-4', tests.op(9)), '{"ok": true}'::jsonb, 'return: light stand to another free hook → ok');
select is((select last_slot_id from public.assets where id = :st), 'H-1-4', 'return: stand last slot H-1-4');
select is(public.return_asset(:a1, 'OK', null, null, tests.op(10)), '{"ok": true}'::jsonb, 'return: camera to its home → ok');
select tests.logout();
rollback to savepoint s;

-- removing the hanger with a stand on it is still REMOVED_WITH_ASSETS
savepoint s;
select tests.login_as('mateusz@studio-a.test');
select is(public.save_layout(jsonb_build_array(tests.fa()), 2, tests.op(1)),
  '{"ok": false, "error": "INVALID_LAYOUT", "issues": [{"code": "REMOVED_WITH_ASSETS", "fixtureId": "F-H", "assetIds": ["dddddddd-0000-0000-0000-000000000009"]}]}'::jsonb,
  'save_layout: removing a hanger with a stand → REMOVED_WITH_ASSETS');
select is(public.save_layout(jsonb_build_array(tests.fa(), tests.fh()), 2, tests.op(2)), '{"ok": true, "layout_version": 2}'::jsonb,
  'save_layout: saved hanger unchanged → no-op');
select tests.logout();
rollback to savepoint s;

-- table checks
select throws_ok($$ update public.fixtures set type = 'sofa' where id = 'F-H' $$, '23514', null, 'fixtures: unknown type rejected');
select throws_ok(format($q$update public.assets set category = 'stand' where id = %L$q$, 'dddddddd-0000-0000-0000-000000000009'),
  '23514', null, 'assets: unknown category rejected');

select * from finish();
rollback;
