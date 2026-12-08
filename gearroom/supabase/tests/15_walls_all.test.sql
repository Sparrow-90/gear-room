begin;
\set helpers_included 1
\ir _helpers.sql
select plan(18);

-- Wall-mounted fixtures on all four walls: NOT_ON_WALL mirrors onWall in mounts.ts.
-- Room 8 x 6 m: back z = -3 (rotation 0), left x = -4 (90), front z = +3 (180), right x = +4 (270).

create function tests.op(n int) returns uuid language sql immutable as
  $$ select ('00000000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid $$;
create function tests.fa(p_over jsonb default '{}') returns jsonb language sql immutable as
  $$ select '{"id": "F-A", "type": "shelf", "prefix": "A", "label": "REGAŁ A", "x": -1, "z": -2.75, "rotation": 0}'::jsonb || p_over $$;
-- hanger on the back wall (x 0.5..2, z -3..-2.7)
create function tests.fh(p_over jsonb default '{}') returns jsonb language sql immutable as
  $$ select '{"id": "F-H", "type": "hanger", "prefix": "H", "label": "WIESZAK H", "x": 1.25, "z": -2.85, "rotation": 0}'::jsonb || p_over $$;
-- pegboard on the back wall (x 0.5..1.7, z -3..-2.8)
create function tests.fp(p_over jsonb default '{}') returns jsonb language sql immutable as
  $$ select '{"id": "F-P", "type": "pegboard", "prefix": "P", "label": "TABLICA P", "x": 1.1, "z": -2.9, "rotation": 0}'::jsonb || p_over $$;
grant execute on function tests.op(int), tests.fa(jsonb), tests.fh(jsonb), tests.fp(jsonb) to authenticated;

\set nw '{"ok": false, "error": "INVALID_LAYOUT", "issues": [{"code": "NOT_ON_WALL", "fixtureId": "F-H"}]}'
\set ok '{"ok": true, "layout_version": 2}'

-- ===== hanger =====
savepoint s;
select tests.login_as('mateusz@studio-a.test');
select is(public.save_layout(jsonb_build_array(tests.fa(), tests.fh()), 1, tests.op(1)), :'ok'::jsonb, 'hanger on the back wall (0) → ok');
rollback to savepoint s;

savepoint s;
select tests.login_as('mateusz@studio-a.test');
select is(public.save_layout(jsonb_build_array(tests.fa(), tests.fh('{"rotation": 90, "x": -3.85, "z": 0.25}')), 1, tests.op(1)), :'ok'::jsonb,
  'hanger on the left wall (90) → ok');
rollback to savepoint s;

savepoint s;
select tests.login_as('mateusz@studio-a.test');
select is(public.save_layout(jsonb_build_array(tests.fa(), tests.fh('{"rotation": 180, "z": 2.85}')), 1, tests.op(1)), :'ok'::jsonb,
  'hanger on the front wall (180) → ok');
rollback to savepoint s;

savepoint s;
select tests.login_as('mateusz@studio-a.test');
select is(public.save_layout(jsonb_build_array(tests.fa(), tests.fh('{"rotation": 270, "x": 3.85, "z": 0.25}')), 1, tests.op(1)), :'ok'::jsonb,
  'hanger on the right wall (270) → ok');
rollback to savepoint s;

savepoint s;
select tests.login_as('mateusz@studio-a.test');
select is(public.save_layout(jsonb_build_array(tests.fa(), tests.fh('{"z": 0.15}')), 1, tests.op(1)), :'nw'::jsonb,
  'hanger in the room centre → NOT_ON_WALL');
select is(public.save_layout(jsonb_build_array(tests.fa(), tests.fh('{"z": 2.85}')), 1, tests.op(2)), :'nw'::jsonb,
  'hanger touching the front wall with rotation 0 → NOT_ON_WALL');
select is(public.save_layout(jsonb_build_array(tests.fa(), tests.fh('{"rotation": 90, "x": 3.85, "z": 0.25}')), 1, tests.op(3)), :'nw'::jsonb,
  'hanger touching the right wall with rotation 90 → NOT_ON_WALL');
select is(public.save_layout(jsonb_build_array(tests.fa(), tests.fh('{"rotation": 180}')), 1, tests.op(4)), :'nw'::jsonb,
  'hanger on the back wall with rotation 180 → NOT_ON_WALL');
select is(public.save_layout(jsonb_build_array(tests.fa(), tests.fh('{"rotation": 270, "x": -3.85, "z": 0.25}')), 1, tests.op(5)), :'nw'::jsonb,
  'hanger on the left wall with rotation 270 → NOT_ON_WALL');
rollback to savepoint s;

-- ===== pegboard =====
savepoint s;
select tests.login_as('mateusz@studio-a.test');
select is(public.save_layout(jsonb_build_array(tests.fa(), tests.fp('{"rotation": 180, "z": 2.9}')), 1, tests.op(1)), :'ok'::jsonb,
  'pegboard on the front wall (180) → ok');
rollback to savepoint s;

savepoint s;
select tests.login_as('mateusz@studio-a.test');
select is(public.save_layout(jsonb_build_array(tests.fa(), tests.fp('{"rotation": 270, "x": 3.9, "z": 0.1}')), 1, tests.op(1)), :'ok'::jsonb,
  'pegboard on the right wall (270) → ok');
rollback to savepoint s;

savepoint s;
select tests.login_as('mateusz@studio-a.test');
select is(public.save_layout(jsonb_build_array(tests.fa(), tests.fp('{"z": 2.9}')), 1, tests.op(1)),
  '{"ok": false, "error": "INVALID_LAYOUT", "issues": [{"code": "NOT_ON_WALL", "fixtureId": "F-P"}]}'::jsonb,
  'pegboard touching the front wall with rotation 0 → NOT_ON_WALL');
rollback to savepoint s;

savepoint s;
select tests.login_as('mateusz@studio-a.test');
select is(public.save_layout(jsonb_build_array(tests.fa(), tests.fp('{"rotation": 90, "x": -3.9, "z": 0.1}')), 1, tests.op(1)), :'ok'::jsonb,
  'pegboard on the left wall (90) still → ok');
rollback to savepoint s;

-- ===== real client floats: a 1.2 m pegboard's centre is -0.5 + 0.6 = 0.09999999999999998 =====
savepoint s;
select tests.login_as('mateusz@studio-a.test');
select is(public.save_layout(jsonb_build_array(tests.fa(), tests.fp('{"rotation": 270, "x": 3.9, "z": 0.09999999999999998}')), 1, tests.op(1)),
  :'ok'::jsonb, 'pegboard on the right wall with float centre z 0.09999999999999998 → ok');
rollback to savepoint s;

savepoint s;
select tests.login_as('mateusz@studio-a.test');
select is(public.save_layout(jsonb_build_array(tests.fa('{"x": -3}'), tests.fp('{"x": 0.09999999999999998}')), 1, tests.op(1)),
  :'ok'::jsonb, 'pegboard on the back wall with float centre x 0.09999999999999998 → ok');
rollback to savepoint s;

savepoint s;
select tests.login_as('mateusz@studio-a.test');
select is(public.save_layout(jsonb_build_array(tests.fa('{"x": -1.5}'), tests.fp('{"x": 0.1}')), 1, tests.op(1)),
  :'ok'::jsonb, 'shelf ending at -0.5 + pegboard at clean x 0.1 on the back wall → ok');
rollback to savepoint s;

-- ===== grid: neither edge on the grid on an axis → rejected =====
savepoint s;
select tests.login_as('mateusz@studio-a.test');
select is(public.save_layout(jsonb_build_array(tests.fa('{"x": -0.9}')), 1, tests.op(1)),
  '{"ok": false, "error": "INVALID_LAYOUT"}'::jsonb, 'shelf shifted 0.1 m off the grid → INVALID_LAYOUT');
rollback to savepoint s;

-- state outside the savepoints is untouched (the seed layout is still version 1)
select is((select layout_version from public.rooms where workspace_id = '11111111-1111-1111-1111-111111111111'), 1,
  'seed: layout version unchanged after the rolled-back saves');

select * from finish();
rollback;
