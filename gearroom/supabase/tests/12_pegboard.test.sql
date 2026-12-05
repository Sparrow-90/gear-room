begin;
\set helpers_included 1
\ir _helpers.sql
select plan(47);

-- P3c: pegboard fixture (mount peg), cable category, category_mounts with peg, NOT_ON_WALL for every wall-mounted fixture.
-- Server-side port of the domain tests (mounts.test.ts, catalog.test.ts, rules.test.ts, layout.test.ts).

create function tests.op(n int) returns uuid language sql immutable as
  $$ select ('00000000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid $$;
create function tests.fa(p_over jsonb default '{}') returns jsonb language sql immutable as
  $$ select '{"id": "F-A", "type": "shelf", "prefix": "A", "label": "REGAŁ A", "x": -1, "z": -2.75, "rotation": 0}'::jsonb || p_over $$;
-- pegboard on the back wall (x 0.5..1.7, z -3..-2.8)
create function tests.fp(p_over jsonb default '{}') returns jsonb language sql immutable as
  $$ select '{"id": "F-P", "type": "pegboard", "prefix": "P", "label": "TABLICA P", "x": 1.1, "z": -2.9, "rotation": 0}'::jsonb || p_over $$;
-- hanger on the back wall (x 2..3.5, z -3..-2.7)
create function tests.fh(p_over jsonb default '{}') returns jsonb language sql immutable as
  $$ select '{"id": "F-H", "type": "hanger", "prefix": "H", "label": "WIESZAK H", "x": 2.75, "z": -2.85, "rotation": 0}'::jsonb || p_over $$;
grant execute on function tests.op(int), tests.fa(jsonb), tests.fp(jsonb), tests.fh(jsonb) to authenticated;

\set a1 '''aaaaaaaa-0000-0000-0000-000000000001'''
\set a2 '''aaaaaaaa-0000-0000-0000-000000000002'''
\set st '''dddddddd-0000-0000-0000-000000000009'''
\set hp '''dddddddd-0000-0000-0000-00000000000a'''
\set wsa '''11111111-1111-1111-1111-111111111111'''

-- ===== catalogue =====
select results_eq(
  'select type, width, depth, height, levels, slots_per_level, mount from public.fixture_types where type = ''pegboard''',
  $$ values ('pegboard', 1.2::numeric, 0.2::numeric, 1.85::numeric, 2, 4, 'peg') $$,
  'fixture_types: pegboard 1.2 × 0.2 × 1.85, 2 levels × 4 slots, mount peg');
select results_eq(
  $$ select c, public.category_mounts(c) from unnest(array['camera','lens','microphone','wireless','headphones','light','light_stand',
       'tripod','battery','recorder','cable','accessory']) c order by c collate "C" $$,
  $$ values ('accessory', array['shelf']), ('battery', array['shelf']), ('cable', array['shelf','peg']), ('camera', array['shelf']),
            ('headphones', array['shelf','peg']), ('lens', array['shelf']), ('light', array['shelf']), ('light_stand', array['hook','stand']),
            ('microphone', array['shelf']), ('recorder', array['shelf']), ('tripod', array['stand']), ('wireless', array['shelf']) $$,
  'category_mounts: matches CATEGORY_MOUNTS');
select results_eq('select asset_code, category from public.assets order by workspace_id, asset_code',
  $$ values ('GR-0001', 'camera'), ('GR-0002', 'lens'), ('GR-0003', 'microphone'),
            ('GR-0001', 'wireless'), ('GR-0002', 'tripod'), ('GR-0001', 'light') $$, 'seed: asset categories unchanged');

-- ===== save_layout: pegboard on a wall =====
savepoint s;
select tests.login_as('mateusz@studio-a.test');
select is(public.save_layout(jsonb_build_array(tests.fa(), tests.fp()), 1, tests.op(1)), '{"ok": true, "layout_version": 2}'::jsonb,
  'save_layout: pegboard on the back wall → ok');
select tests.logout();
select is((select count(*)::int from public.slots where workspace_id = :wsa and fixture_id = 'F-P'), 8, 'save_layout: pegboard gets 8 slots');
select results_eq($$ select id, level, slot_index from public.slots where workspace_id = '11111111-1111-1111-1111-111111111111'
                    and fixture_id = 'F-P' and slot_index = 4 order by level $$,
  $$ values ('P-1-4', 1, 4), ('P-2-4', 2, 4) $$, 'save_layout: pegboard slots are on 2 levels');
select is(public.slot_mount(:wsa, 'P-2-3'), 'peg', 'slot_mount: pegboard slot → peg');
rollback to savepoint s;

savepoint s;
select tests.login_as('mateusz@studio-a.test');
select is(public.save_layout(jsonb_build_array(tests.fa(), tests.fp('{"rotation": 90, "x": -3.9, "z": 0.1}')), 1, tests.op(1)),
  '{"ok": true, "layout_version": 2}'::jsonb, 'save_layout: pegboard on the left wall (rotation 90) → ok');
select tests.logout();
rollback to savepoint s;

savepoint s;
select tests.login_as('mateusz@studio-a.test');
select is(public.save_layout(jsonb_build_array(tests.fa(), tests.fp('{"z": -2.4}')), 1, tests.op(1)),
  '{"ok": false, "error": "INVALID_LAYOUT", "issues": [{"code": "NOT_ON_WALL", "fixtureId": "F-P"}]}'::jsonb,
  'save_layout: pegboard off the back wall → NOT_ON_WALL');
select is(public.save_layout(jsonb_build_array(tests.fa(), tests.fp('{"rotation": 180}')), 1, tests.op(2)),
  '{"ok": false, "error": "INVALID_LAYOUT", "issues": [{"code": "NOT_ON_WALL", "fixtureId": "F-P"}]}'::jsonb,
  'save_layout: pegboard at the back wall, rotation 180 → NOT_ON_WALL');
select is(public.save_layout(jsonb_build_array(tests.fa(), tests.fp('{"rotation": 270, "x": -3.9, "z": 0.1}')), 1, tests.op(5)),
  '{"ok": false, "error": "INVALID_LAYOUT", "issues": [{"code": "NOT_ON_WALL", "fixtureId": "F-P"}]}'::jsonb,
  'save_layout: pegboard on the left wall, rotation 270 → NOT_ON_WALL');
select is(public.save_layout(jsonb_build_array(tests.fa(), tests.fp('{"z": 2.6}')), 1, tests.op(6)),
  '{"ok": false, "error": "INVALID_LAYOUT", "issues": [{"code": "NOT_ON_WALL", "fixtureId": "F-P"}]}'::jsonb,
  'save_layout: pegboard at the front (+z) with rotation 0 → NOT_ON_WALL');
select is(public.save_layout(jsonb_build_array(tests.fa(), tests.fp('{"rotation": 90, "x": -3.4, "z": 0.1}')), 1, tests.op(3)),
  '{"ok": false, "error": "INVALID_LAYOUT", "issues": [{"code": "NOT_ON_WALL", "fixtureId": "F-P"}]}'::jsonb,
  'save_layout: pegboard half a metre off the left wall → NOT_ON_WALL');
select is(public.save_layout(jsonb_build_array(tests.fa(), tests.fp('{"z": 3.1, "label": " "}')), 1, tests.op(4)),
  '{"ok": false, "error": "INVALID_LAYOUT", "issues": [{"code": "OUT_OF_ROOM", "fixtureId": "F-P"}, {"code": "NOT_ON_WALL", "fixtureId": "F-P"}, {"code": "EMPTY_NAME", "fixtureId": "F-P"}]}'::jsonb,
  'save_layout: issue order OUT_OF_ROOM → NOT_ON_WALL → EMPTY_NAME');
select tests.logout();
rollback to savepoint s;

-- the hanger keeps validating as in P3b, next to a pegboard
savepoint s;
select tests.login_as('mateusz@studio-a.test');
select is(public.save_layout(jsonb_build_array(tests.fa(), tests.fp(), tests.fh()), 1, tests.op(1)), '{"ok": true, "layout_version": 2}'::jsonb,
  'save_layout: pegboard and hanger on the back wall → ok');
select is(public.save_layout(jsonb_build_array(tests.fa(), tests.fp(), tests.fh('{"z": 0.15}')), 2, tests.op(2)),
  '{"ok": false, "error": "INVALID_LAYOUT", "issues": [{"code": "NOT_ON_WALL", "fixtureId": "F-H"}]}'::jsonb,
  'save_layout: hanger in the middle of the room → NOT_ON_WALL');
select tests.logout();
rollback to savepoint s;

-- ===== setup: Studio A gets pegboard F-P (P-1-1…P-2-4), hanger F-H (H-1-1…6), headphones GR-0010 on P-1-1, stand GR-0009 on H-1-1 =====
insert into public.fixtures (workspace_id, id, type, prefix, label, x, z, rotation) values
  (:wsa, 'F-P', 'pegboard', 'P', 'TABLICA P', 1.1, -2.9, 0), (:wsa, 'F-H', 'hanger', 'H', 'WIESZAK H', 2.75, -2.85, 0);
insert into public.slots (workspace_id, id, fixture_id, label, level, slot_index)
  select :wsa, 'P-' || l || '-' || i, 'F-P', 'P·' || l || '·' || i, l, i from generate_series(1, 2) l, generate_series(1, 4) i;
insert into public.slots (workspace_id, id, fixture_id, label, level, slot_index)
  select :wsa, 'H-1-' || i, 'F-H', 'H·1·' || i, 1, i from generate_series(1, 6) as i;
update public.rooms set layout_version = 2, next_fixture_prefix = 'Q' where workspace_id = :wsa;
insert into public.assets (id, workspace_id, asset_code, name, category, home_slot_id, last_slot_id) values
  (:st, :wsa, 'GR-0009', 'Manfrotto 1004', 'light_stand', 'H-1-1', 'H-1-1'),
  (:hp, :wsa, 'GR-0010', 'Sony MDR-7506', 'headphones', 'P-1-1', 'P-1-1');
update public.workspaces set next_asset_number = 11 where id = :wsa;

-- ===== create_asset =====
savepoint s;
select tests.login_as('mateusz@studio-a.test');
select is((public.create_asset('Kabel XLR', 'cable', null, 'P-1-2', tests.op(1)))->>'ok', 'true', 'create: cable on a peg → ok');
select is((public.create_asset('Kabel USB', 'cable', null, 'A-3-1', tests.op(2)))->>'ok', 'true', 'create: cable on a free shelf → ok');
select is((public.create_asset('AKG K240', 'headphones', null, 'P-2-1', tests.op(3)))->>'ok', 'true', 'create: headphones on a peg → ok');
select is(public.create_asset('Słuchawki', 'headphones', null, 'H-1-2', tests.op(4)), '{"ok": false, "error": "SLOT_MOUNT_MISMATCH"}'::jsonb,
  'create: headphones on a hook → SLOT_MOUNT_MISMATCH');
select is(public.create_asset('Kabel', 'cable', null, 'H-1-2', tests.op(5)), '{"ok": false, "error": "SLOT_MOUNT_MISMATCH"}'::jsonb,
  'create: cable on a hook → SLOT_MOUNT_MISMATCH');
select is(public.create_asset('Statyw', 'light_stand', null, 'P-1-3', tests.op(6)), '{"ok": false, "error": "SLOT_MOUNT_MISMATCH"}'::jsonb,
  'create: light stand on a peg → SLOT_MOUNT_MISMATCH');
select is(public.create_asset('Kamera', 'camera', null, 'P-1-3', tests.op(7)), '{"ok": false, "error": "SLOT_MOUNT_MISMATCH"}'::jsonb,
  'create: camera on a peg → SLOT_MOUNT_MISMATCH');
select is(public.create_asset('Zasilacz', 'accessory', null, 'P-1-3', tests.op(8)), '{"ok": false, "error": "SLOT_MOUNT_MISMATCH"}'::jsonb,
  'create: accessory on a peg → SLOT_MOUNT_MISMATCH');
select is(public.create_asset('X', 'cable', null, 'Z-9-9', tests.op(9)), '{"ok": false, "error": "UNKNOWN_SLOT"}'::jsonb, 'create: unknown slot → UNKNOWN_SLOT');
select is(public.create_asset('X', 'cable', null, 'P-1-1', tests.op(10)), '{"ok": false, "error": "SLOT_OCCUPIED"}'::jsonb,
  'create: occupied peg → SLOT_OCCUPIED');
select is(public.create_asset('X', 'camera', null, 'P-1-1', tests.op(11)), '{"ok": false, "error": "SLOT_MOUNT_MISMATCH"}'::jsonb,
  'create: occupied peg for a camera → SLOT_MOUNT_MISMATCH (mount before occupancy)');
select is(public.create_asset('X', 'cord', null, 'P-1-3', tests.op(12)), '{"ok": false, "error": "INVALID_INPUT"}'::jsonb, 'create: unknown category → INVALID_INPUT');
select tests.logout();
rollback to savepoint s;

savepoint s;
select tests.login_as('piotrek@studio-a.test');
select is(public.create_asset('Kabel', 'cable', null, 'P-1-2', tests.op(1)), '{"ok": false, "error": "NOT_ADMIN"}'::jsonb, 'create: member → NOT_ADMIN');
select tests.logout();
rollback to savepoint s;

-- ===== update_asset =====
savepoint s;
select tests.login_as('mateusz@studio-a.test');
select is(public.update_asset(:hp, '{"homeSlotId": "H-1-2"}'::jsonb, tests.op(1)), '{"ok": false, "error": "SLOT_MOUNT_MISMATCH"}'::jsonb,
  'update: headphones moved to a hook → SLOT_MOUNT_MISMATCH');
select is(public.update_asset(:hp, '{"category": "camera"}'::jsonb, tests.op(2)), '{"ok": false, "error": "SLOT_MOUNT_MISMATCH"}'::jsonb,
  'update: headphones on a peg → camera → SLOT_MOUNT_MISMATCH');
select is(public.update_asset(:a1, '{"homeSlotId": "P-1-2"}'::jsonb, tests.op(3)), '{"ok": false, "error": "SLOT_MOUNT_MISMATCH"}'::jsonb,
  'update: camera moved to a peg → SLOT_MOUNT_MISMATCH');
select is(public.update_asset(:st, '{"homeSlotId": "P-1-2"}'::jsonb, tests.op(4)), '{"ok": false, "error": "SLOT_MOUNT_MISMATCH"}'::jsonb,
  'update: light stand moved to a peg → SLOT_MOUNT_MISMATCH');
select is(public.update_asset(:a1, '{"category": "cable", "homeSlotId": "P-1-1"}'::jsonb, tests.op(5)), '{"ok": false, "error": "SLOT_OCCUPIED"}'::jsonb,
  'update: cable to an occupied peg → SLOT_OCCUPIED');
select is(public.update_asset(:a1, '{"category": "cable", "homeSlotId": "P-1-2"}'::jsonb, tests.op(6)), '{"ok": true}'::jsonb,
  'update: camera → cable moved to a free peg → ok');
select is(public.update_asset(:a2, '{"category": "accessory"}'::jsonb, tests.op(7)), '{"ok": true}'::jsonb, 'update: lens → accessory → ok');
select is(public.update_asset(:a2, '{"category": "cable"}'::jsonb, tests.op(8)), '{"ok": true}'::jsonb, 'update: accessory → cable on a shelf → ok');
select tests.logout();
select is((select category || '@' || home_slot_id from public.assets where id = :a1), 'cable@P-1-2', 'update: GR-0001 is a cable on P-1-2');
rollback to savepoint s;

-- ===== return_asset =====
savepoint s;
select tests.login_as('piotrek@studio-a.test');
select is((public.checkout_asset(:hp, tests.op(1)))->>'ok', 'true', 'return setup: headphones checked out from the peg');
select tests.logout();
select tests.login_as('mateusz@studio-a.test');
select is(public.return_asset(:hp, 'OK', null, 'H-1-2', tests.op(2)), '{"ok": false, "error": "SLOT_MOUNT_MISMATCH"}'::jsonb,
  'return: headphones to a hook → SLOT_MOUNT_MISMATCH');
select is(public.return_asset(:hp, 'OK', null, 'P-1-2', tests.op(3)), '{"ok": true}'::jsonb, 'return: headphones to another peg → ok');
select tests.logout();
rollback to savepoint s;

savepoint s;
select tests.login_as('piotrek@studio-a.test');
select is((public.checkout_asset(:hp, tests.op(1)))->>'ok', 'true', 'return setup: headphones checked out');
select is(public.return_asset(:hp, 'OK', null, null, tests.op(2)), '{"ok": true}'::jsonb, 'return: a member returns headphones to their peg → ok');
select tests.logout();
select is((select last_slot_id from public.assets where id = :hp), 'P-1-1', 'return: headphones back on P-1-1');
rollback to savepoint s;

select tests.login_as('mateusz@studio-a.test');
select is(public.save_layout(jsonb_build_array(tests.fa(), tests.fh()), 2, tests.op(1)),
  '{"ok": false, "error": "INVALID_LAYOUT", "issues": [{"code": "REMOVED_WITH_ASSETS", "fixtureId": "F-P", "assetIds": ["dddddddd-0000-0000-0000-00000000000a"]}]}'::jsonb,
  'save_layout: removing a pegboard with headphones → REMOVED_WITH_ASSETS');
select tests.logout();

select throws_ok(format($q$update public.assets set category = 'cord' where id = %L$q$, 'dddddddd-0000-0000-0000-00000000000a'),
  '23514', null, 'assets: unknown category rejected');
select lives_ok(format($q$update public.assets set category = 'cable' where id = %L$q$, 'dddddddd-0000-0000-0000-00000000000a'),
  'assets: cable category accepted');

select * from finish();
rollback;
