begin;
\set helpers_included 1
\ir _helpers.sql
select plan(32);

-- P3d: stand box fixture (mount stand), tripod only in a stand slot, light stand on a hook or in a box.
-- Server-side port of the domain tests (mounts.test.ts, fixtureTypes.test.ts, seed.test.ts).

create function tests.op(n int) returns uuid language sql immutable as
  $$ select ('00000000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid $$;
create function tests.fa(p_over jsonb default '{}') returns jsonb language sql immutable as
  $$ select '{"id": "F-A", "type": "shelf", "prefix": "A", "label": "REGAŁ A", "x": -1, "z": -2.75, "rotation": 0}'::jsonb || p_over $$;
-- stand box in the middle of the room: a floor fixture, no wall
create function tests.fs(p_over jsonb default '{}') returns jsonb language sql immutable as
  $$ select '{"id": "F-S", "type": "stand_box", "prefix": "S", "label": "BOX S", "x": 0, "z": 0.25, "rotation": 0}'::jsonb || p_over $$;
grant execute on function tests.op(int), tests.fa(jsonb), tests.fs(jsonb) to authenticated;

\set a1 '''aaaaaaaa-0000-0000-0000-000000000001'''
\set st '''dddddddd-0000-0000-0000-000000000009'''
\set wsa '''11111111-1111-1111-1111-111111111111'''

-- ===== catalogue =====
select results_eq(
  'select type, width, depth, height, levels, slots_per_level, mount from public.fixture_types where type = ''stand_box''',
  $$ values ('stand_box', 1.0::numeric, 0.5::numeric, 0.8::numeric, 2, 4, 'stand') $$,
  'fixture_types: stand_box 1.0 × 0.5 × 0.8, 2 levels × 4 slots, mount stand');
select results_eq(
  $$ select c, public.category_mounts(c) from unnest(array['camera','lens','microphone','wireless','headphones','light','light_stand',
       'tripod','battery','recorder','cable','accessory']) c order by c collate "C" $$,
  $$ values ('accessory', array['shelf']), ('battery', array['shelf']), ('cable', array['shelf','peg']), ('camera', array['shelf']),
            ('headphones', array['shelf','peg']), ('lens', array['shelf']), ('light', array['shelf']), ('light_stand', array['hook','stand']),
            ('microphone', array['shelf']), ('recorder', array['shelf']), ('tripod', array['stand']), ('wireless', array['shelf']) $$,
  'category_mounts: matches CATEGORY_MOUNTS');

-- ===== seed: the tripod stands in Studio B's box and every seeded asset is accepted by its slot =====
select is((select count(*)::int from public.fixtures where workspace_id = '22222222-2222-2222-2222-222222222222' and type = 'stand_box'), 1,
  'seed: Studio B has a stand box');
select is((select home_slot_id from public.assets where workspace_id = '22222222-2222-2222-2222-222222222222' and category = 'tripod'),
  'B-1-1', 'seed: tripod in the box slot B-1-1');
select is(public.slot_mount('22222222-2222-2222-2222-222222222222', 'B-2-4'), 'stand', 'slot_mount: box slot → stand');
select is((select count(*)::int from public.assets a where not public.slot_accepts(a.workspace_id, a.home_slot_id, a.category)), 0,
  'seed: every asset category is accepted by its home slot');

-- ===== save_layout: the box needs no wall (on the pristine seed, before the setup below) =====
savepoint s;
select tests.login_as('mateusz@studio-a.test');
select is(public.save_layout(jsonb_build_array(tests.fa(), tests.fs('{"id": "F-B", "prefix": "B"}')), 1, tests.op(1)),
  '{"ok": true, "layout_version": 2}'::jsonb, 'save_layout: box in the middle of the room (no wall) → ok');
select tests.logout();
select is((select count(*)::int from public.slots where workspace_id = :wsa and fixture_id = 'F-B'), 8, 'save_layout: box gets 8 slots');
select is((select count(*)::int from public.slots where workspace_id = :wsa and fixture_id = 'F-B' and public.slot_mount(workspace_id, id) = 'stand'), 8,
  'save_layout: every box slot is a stand slot');
select tests.login_as('mateusz@studio-a.test');
select is(public.save_layout(jsonb_build_array(tests.fa(), tests.fs('{"id": "F-B", "prefix": "B", "rotation": 90, "x": 1.25, "z": 1}')), 2, tests.op(2)),
  '{"ok": true, "layout_version": 3}'::jsonb, 'save_layout: rotated box away from the walls → ok');
select tests.logout();
rollback to savepoint s;

-- ===== setup: Studio A gets box F-S (S-1-1…S-2-4) and a tripod GR-0009 in S-1-1; hanger H with hook H-1-1 =====
insert into public.fixtures (workspace_id, id, type, prefix, label, x, z, rotation) values
  (:wsa, 'F-S', 'stand_box', 'S', 'BOX S', 0, 0, 0), (:wsa, 'F-H', 'hanger', 'H', 'WIESZAK H', 2.75, -2.85, 0);
insert into public.slots (workspace_id, id, fixture_id, label, level, slot_index)
  select :wsa, 'S-' || l || '-' || i, 'F-S', 'S·' || l || '·' || i, l, i from generate_series(1, 2) l, generate_series(1, 4) i;
insert into public.slots (workspace_id, id, fixture_id, label, level, slot_index)
  select :wsa, 'H-1-' || i, 'F-H', 'H·1·' || i, 1, i from generate_series(1, 6) as i;
update public.rooms set layout_version = 2, next_fixture_prefix = 'T' where workspace_id = :wsa;
insert into public.assets (id, workspace_id, asset_code, name, category, home_slot_id, last_slot_id) values
  (:st, :wsa, 'GR-0009', 'Manfrotto 055', 'tripod', 'S-1-1', 'S-1-1');
update public.workspaces set next_asset_number = 10 where id = :wsa;
select is(public.slot_mount(:wsa, 'S-2-3'), 'stand', 'setup: box slot → stand');

-- ===== create_asset =====
savepoint s;
select tests.login_as('mateusz@studio-a.test');
select is((public.create_asset('Statyw', 'tripod', null, 'S-1-2', tests.op(1)))->>'ok', 'true', 'create: tripod in a box slot → ok');
select is(public.create_asset('Statyw', 'tripod', null, 'A-3-1', tests.op(2)), '{"ok": false, "error": "SLOT_MOUNT_MISMATCH"}'::jsonb,
  'create: tripod on a shelf → SLOT_MOUNT_MISMATCH');
select is(public.create_asset('Statyw', 'tripod', null, 'H-1-2', tests.op(3)), '{"ok": false, "error": "SLOT_MOUNT_MISMATCH"}'::jsonb,
  'create: tripod on a hook → SLOT_MOUNT_MISMATCH');
select is((public.create_asset('Lampa st.', 'light_stand', null, 'S-1-3', tests.op(4)))->>'ok', 'true', 'create: light stand in a box slot → ok');
select is((public.create_asset('Lampa st.', 'light_stand', null, 'H-1-2', tests.op(5)))->>'ok', 'true', 'create: light stand on a hook → ok');
select is(public.create_asset('Lampa st.', 'light_stand', null, 'A-3-1', tests.op(6)), '{"ok": false, "error": "SLOT_MOUNT_MISMATCH"}'::jsonb,
  'create: light stand on a shelf → SLOT_MOUNT_MISMATCH');
select is(public.create_asset('Kamera', 'camera', null, 'S-2-1', tests.op(7)), '{"ok": false, "error": "SLOT_MOUNT_MISMATCH"}'::jsonb,
  'create: camera in a box slot → SLOT_MOUNT_MISMATCH');
select is(public.create_asset('X', 'tripod', null, 'S-1-1', tests.op(8)), '{"ok": false, "error": "SLOT_OCCUPIED"}'::jsonb,
  'create: occupied box slot for a tripod → SLOT_OCCUPIED');
select is(public.create_asset('X', 'camera', null, 'S-1-1', tests.op(9)), '{"ok": false, "error": "SLOT_MOUNT_MISMATCH"}'::jsonb,
  'create: occupied box slot for a camera → SLOT_MOUNT_MISMATCH (mount before occupancy)');
select is(public.create_asset('X', 'tripod', null, 'Z-9-9', tests.op(10)), '{"ok": false, "error": "UNKNOWN_SLOT"}'::jsonb,
  'create: unknown slot → UNKNOWN_SLOT');
select tests.logout();
rollback to savepoint s;

-- ===== update_asset =====
savepoint s;
select tests.login_as('mateusz@studio-a.test');
select is(public.update_asset(:st, '{"homeSlotId": "A-3-1"}'::jsonb, tests.op(1)), '{"ok": false, "error": "SLOT_MOUNT_MISMATCH"}'::jsonb,
  'update: tripod moved to a shelf → SLOT_MOUNT_MISMATCH');
select is(public.update_asset(:st, '{"homeSlotId": "H-1-1"}'::jsonb, tests.op(2)), '{"ok": false, "error": "SLOT_MOUNT_MISMATCH"}'::jsonb,
  'update: tripod moved to a hook → SLOT_MOUNT_MISMATCH');
select is(public.update_asset(:st, '{"category": "camera"}'::jsonb, tests.op(3)), '{"ok": false, "error": "SLOT_MOUNT_MISMATCH"}'::jsonb,
  'update: tripod in a box becomes a camera → SLOT_MOUNT_MISMATCH');
select is(public.update_asset(:a1, '{"category": "tripod"}'::jsonb, tests.op(4)), '{"ok": false, "error": "SLOT_MOUNT_MISMATCH"}'::jsonb,
  'update: camera on a shelf becomes a tripod → SLOT_MOUNT_MISMATCH');
select is(public.update_asset(:st, '{"homeSlotId": "S-2-1"}'::jsonb, tests.op(5)), '{"ok": true}'::jsonb,
  'update: tripod moved to another box slot → ok');
select is(public.update_asset(:st, '{"category": "light_stand", "homeSlotId": "H-1-1"}'::jsonb, tests.op(6)), '{"ok": true}'::jsonb,
  'update: tripod becomes a light stand on a hook → ok');
select tests.logout();
rollback to savepoint s;

-- ===== return_asset =====
savepoint s;
select tests.login_as('mateusz@studio-a.test');
select is((public.checkout_asset(:st, tests.op(1)))->>'ok', 'true', 'return setup: tripod checked out');
select is(public.return_asset(:st, 'OK', null, 'A-3-1', tests.op(2)), '{"ok": false, "error": "SLOT_MOUNT_MISMATCH"}'::jsonb,
  'return: tripod to a shelf → SLOT_MOUNT_MISMATCH');
select is(public.return_asset(:st, 'OK', null, 'S-1-1', tests.op(3)), '{"ok": true}'::jsonb, 'return: tripod to its box slot → ok');
select tests.logout();
rollback to savepoint s;

-- ===== constraints (outside savepoints) =====
select throws_ok($$ insert into public.fixture_types values ('x', 1, 1, 1, 1, 1, 'floor') $$, '23514', null, 'fixture_types: unknown mount rejected');
select lives_ok($$ insert into public.fixtures (workspace_id, id, type, prefix, label, x, z, rotation)
                   values ('33333333-3333-3333-3333-333333333333', 'F-S', 'stand_box', 'S', 'BOX S', 0, 0.25, 0) $$, 'fixtures: stand_box type accepted');

select * from finish();
rollback;
