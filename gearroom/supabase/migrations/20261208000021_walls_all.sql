-- Wall-mounted fixtures on all four walls (hanger, pegboard): save_layout changes in two places, everything else is
-- identical to its definition in 20261205000017_pegboard.sql (signature, security definer, search_path, locking,
-- idempotency, error codes, grants):
--   1. grid check: per axis the footprint's min OR max edge must lie on the 0.5 m grid (mirrors onGrid in
--      gearroom/src/domain/fixtureTypes.ts), with the same 1e-6 tolerance as onGrid and NOT_ON_WALL (the client sends raw
--      JS floats, e.g. 0.09999999999999998 for a 1.2 m pegboard, which an exact decimal check would reject). A thin wall fixture flush with the front or right wall qualifies by its
--      max edge; floor fixtures (sizes in multiples of 0.5) are unaffected.
--   2. NOT_ON_WALL: back edge on the wall it faces, rotation 0 = back (min_z), 90 = left (min_x), 180 = front (max_z),
--      270 = right (max_x) (mirrors onWall in gearroom/src/domain/mounts.ts).
-- No data migration: existing fixtures keep their positions.

create or replace function public.save_layout(p_fixtures jsonb, p_expected_version int, p_operation_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_ws uuid;
  v_role text;
  v_room public.rooms;
  v_el jsonb;
  v_ord bigint;
  v_ft public.fixture_types;
  v_old public.fixtures;
  v_id text;
  v_prefix text;
  v_x numeric;
  v_z numeric;
  v_rot numeric;
  v_sx numeric;
  v_sz numeric;
  v_ids text[] := '{}';
  v_new_prefixes text[] := '{}';
  v_draft jsonb := '[]'::jsonb;
  v_half_w numeric;
  v_half_d numeric;
  v_issues jsonb := '[]'::jsonb;
  v_added jsonb;
  v_removed jsonb;
  v_moved jsonb;
  v_renamed jsonb;
  v_next text;
  v_cand text;
  r record;
begin
  select workspace_id, role into v_ws, v_role from public.memberships where user_id = v_uid for share;
  if v_ws is null then return jsonb_build_object('ok', false, 'error', 'NOT_MEMBER'); end if;
  if p_operation_id is null then return jsonb_build_object('ok', false, 'error', 'INVALID_INPUT'); end if;
  if exists (select 1 from public.activity_events where workspace_id = v_ws and operation_id = p_operation_id::text) then
    return jsonb_build_object('ok', true, 'duplicate', true);
  end if;
  if v_role <> 'admin' then return jsonb_build_object('ok', false, 'error', 'NOT_ADMIN'); end if;

  perform 1 from public.workspaces where id = v_ws for no key update;
  select * into v_room from public.rooms where workspace_id = v_ws for update;
  -- re-check under the lock: a concurrent call with the same operation id may have just committed
  if exists (select 1 from public.activity_events where workspace_id = v_ws and operation_id = p_operation_id::text) then
    return jsonb_build_object('ok', true, 'duplicate', true);
  end if;
  if p_expected_version is distinct from v_room.layout_version then
    return jsonb_build_object('ok', false, 'error', 'LAYOUT_CONFLICT');
  end if;

  -- shape (fixtureShapeValid) and identity (identityValid)
  if p_fixtures is null or jsonb_typeof(p_fixtures) <> 'array' then
    return jsonb_build_object('ok', false, 'error', 'INVALID_LAYOUT');
  end if;
  for v_el, v_ord in select e.value, e.ordinality from jsonb_array_elements(p_fixtures) with ordinality e loop
    -- separate steps: SQL does not promise short-circuit evaluation, and the numeric casts need the type checks first
    if jsonb_typeof(v_el) <> 'object' then return jsonb_build_object('ok', false, 'error', 'INVALID_LAYOUT'); end if;
    if jsonb_typeof(v_el->'prefix') is distinct from 'string' or jsonb_typeof(v_el->'type') is distinct from 'string'
       or jsonb_typeof(v_el->'rotation') is distinct from 'number'
       or jsonb_typeof(v_el->'x') is distinct from 'number' or jsonb_typeof(v_el->'z') is distinct from 'number'
       or jsonb_typeof(v_el->'label') is distinct from 'string' or jsonb_typeof(v_el->'id') is distinct from 'string' then
      return jsonb_build_object('ok', false, 'error', 'INVALID_LAYOUT');
    end if;
    if (v_el->>'prefix') !~ '^[A-Z]+$' or (v_el->>'rotation')::numeric not in (0, 90, 180, 270) then
      return jsonb_build_object('ok', false, 'error', 'INVALID_LAYOUT');
    end if;
    select * into v_ft from public.fixture_types where type = v_el->>'type';
    if not found then return jsonb_build_object('ok', false, 'error', 'INVALID_LAYOUT'); end if;
    v_id := v_el->>'id';
    v_prefix := v_el->>'prefix';
    v_x := (v_el->>'x')::numeric;
    v_z := (v_el->>'z')::numeric;
    v_rot := (v_el->>'rotation')::numeric;
    -- footprint: at 90/270 width and depth swap
    if v_rot % 180 = 0 then v_sx := v_ft.width; v_sz := v_ft.depth; else v_sx := v_ft.depth; v_sz := v_ft.width; end if;
    -- onGrid(f): per axis the footprint's min or max edge lies on the 0.5 m grid
    -- with the same 1e-6 tolerance: the client sends raw floats (a 1.2 m pegboard's centre is 0.09999999999999998)
    if not ((abs((v_x - v_sx / 2) - round((v_x - v_sx / 2) / 0.5) * 0.5) < 0.000001
             or abs((v_x + v_sx / 2) - round((v_x + v_sx / 2) / 0.5) * 0.5) < 0.000001)
            and (abs((v_z - v_sz / 2) - round((v_z - v_sz / 2) / 0.5) * 0.5) < 0.000001
                 or abs((v_z + v_sz / 2) - round((v_z + v_sz / 2) / 0.5) * 0.5) < 0.000001)) then
      return jsonb_build_object('ok', false, 'error', 'INVALID_LAYOUT');
    end if;
    if v_id = any (v_ids) or v_id <> 'F-' || v_prefix then
      return jsonb_build_object('ok', false, 'error', 'INVALID_LAYOUT');
    end if;
    v_ids := v_ids || v_id;
    select * into v_old from public.fixtures where workspace_id = v_ws and id = v_id;
    if found then
      if v_old.type <> v_ft.type or v_old.prefix <> v_prefix then
        return jsonb_build_object('ok', false, 'error', 'INVALID_LAYOUT');
      end if;
    else
      if public.prefix_before(v_prefix, v_room.next_fixture_prefix) or v_prefix = any (v_new_prefixes) then
        return jsonb_build_object('ok', false, 'error', 'INVALID_LAYOUT');
      end if;
      v_new_prefixes := v_new_prefixes || v_prefix;
    end if;
    v_draft := v_draft || jsonb_build_array(jsonb_build_object(
      'ord', v_ord, 'id', v_id, 'type', v_ft.type, 'prefix', v_prefix,
      'label', regexp_replace(v_el->>'label', '^\s+|\s+$', '', 'g'),
      'x', trim_scale(v_x), 'z', trim_scale(v_z), 'rotation', v_rot::int,
      'min_x', v_x - v_sx / 2, 'max_x', v_x + v_sx / 2, 'min_z', v_z - v_sz / 2, 'max_z', v_z + v_sz / 2));
  end loop;

  -- validateLayout: per fixture OUT_OF_ROOM, NOT_ON_WALL, EMPTY_NAME; then OVERLAP pairs, DUPLICATE_NAME, REMOVED_WITH_ASSETS.
  -- Touching edges (fixture–fixture or fixture–wall) are fine.
  v_half_w := v_room.grid_width / 2;
  v_half_d := v_room.grid_depth / 2;
  for r in select * from jsonb_to_recordset(v_draft)
             as d(ord bigint, id text, type text, rotation int, label text,
                  min_x numeric, max_x numeric, min_z numeric, max_z numeric)
           order by d.ord loop
    if r.min_x < -v_half_w or r.max_x > v_half_w or r.min_z < -v_half_d or r.max_z > v_half_d then
      v_issues := v_issues || jsonb_build_array(jsonb_build_object('code', 'OUT_OF_ROOM', 'fixtureId', r.id));
    end if;
    -- onWall (mounts.ts): a wall-mounted fixture's back edge on the wall it faces: back (rotation 0), left (90), front (180), right (270)
    if r.type in ('hanger', 'pegboard') and not coalesce(
         (r.rotation = 0 and abs(r.min_z + v_half_d) < 0.000001) or (r.rotation = 90 and abs(r.min_x + v_half_w) < 0.000001)
         or (r.rotation = 180 and abs(r.max_z - v_half_d) < 0.000001) or (r.rotation = 270 and abs(r.max_x - v_half_w) < 0.000001),
         false) then
      v_issues := v_issues || jsonb_build_array(jsonb_build_object('code', 'NOT_ON_WALL', 'fixtureId', r.id));
    end if;
    if r.label = '' then
      v_issues := v_issues || jsonb_build_array(jsonb_build_object('code', 'EMPTY_NAME', 'fixtureId', r.id));
    end if;
  end loop;

  v_issues := v_issues || coalesce((
    with d as (select * from jsonb_to_recordset(v_draft)
                 as d(ord bigint, id text, min_x numeric, max_x numeric, min_z numeric, max_z numeric))
    select jsonb_agg(jsonb_build_object('code', 'OVERLAP', 'fixtureIds', jsonb_build_array(a.id, b.id)) order by a.ord, b.ord)
    from d a join d b on a.ord < b.ord
    where a.min_x < b.max_x and b.min_x < a.max_x and a.min_z < b.max_z and b.min_z < a.max_z), '[]'::jsonb);

  -- names compared trimmed (already) and case-insensitively; groups in order of first occurrence
  v_issues := v_issues || coalesce((
    select jsonb_agg(jsonb_build_object('code', 'DUPLICATE_NAME', 'fixtureIds', g.ids) order by g.first_ord)
    from (select min(d.ord) as first_ord, jsonb_agg(d.id order by d.ord) as ids
          from jsonb_to_recordset(v_draft) as d(ord bigint, id text, label text)
          where d.label <> ''
          group by lower(d.label)
          having count(*) > 1) g), '[]'::jsonb);

  -- occupancy counts home and last slot of non-ARCHIVED assets (spec decision 1)
  v_issues := v_issues || coalesce((
    select jsonb_agg(jsonb_build_object('code', 'REMOVED_WITH_ASSETS', 'fixtureId', f.id, 'assetIds', h.asset_ids)
                     order by length(f.prefix), f.prefix collate "C")
    from public.fixtures f
    cross join lateral (
      select jsonb_agg(a.id order by length(a.asset_code), a.asset_code collate "C") as asset_ids
      from public.assets a
      where a.workspace_id = v_ws and a.status <> 'ARCHIVED'
        and exists (select 1 from public.slots s
                    where s.workspace_id = v_ws and s.fixture_id = f.id and s.id in (a.home_slot_id, a.last_slot_id))) h
    where f.workspace_id = v_ws and not (f.id = any (v_ids)) and h.asset_ids is not null), '[]'::jsonb);

  if jsonb_array_length(v_issues) > 0 then
    return jsonb_build_object('ok', false, 'error', 'INVALID_LAYOUT', 'issues', v_issues);
  end if;

  -- diff against the saved layout
  select coalesce(jsonb_agg(d.id order by d.ord) filter (where f.id is null), '[]'::jsonb),
         coalesce(jsonb_agg(d.id order by d.ord)
                    filter (where f.id is not null and (f.x <> d.x or f.z <> d.z or f.rotation <> d.rotation)), '[]'::jsonb),
         coalesce(jsonb_agg(d.id order by d.ord) filter (where f.id is not null and f.label <> d.label), '[]'::jsonb)
    into v_added, v_moved, v_renamed
    from jsonb_to_recordset(v_draft) as d(ord bigint, id text, label text, x numeric, z numeric, rotation int)
    left join public.fixtures f on f.workspace_id = v_ws and f.id = d.id;
  select coalesce(jsonb_agg(f.id order by length(f.prefix), f.prefix collate "C"), '[]'::jsonb) into v_removed
    from public.fixtures f where f.workspace_id = v_ws and not (f.id = any (v_ids));
  -- nothing changed: no write, no event, no version bump
  if jsonb_array_length(v_added) + jsonb_array_length(v_removed) + jsonb_array_length(v_moved) + jsonb_array_length(v_renamed) = 0 then
    return jsonb_build_object('ok', true, 'layout_version', v_room.layout_version);
  end if;

  -- removed fixtures lose their slots (cascade); survivors keep theirs, so slot ids stay stable when moved or rotated
  delete from public.fixtures f where f.workspace_id = v_ws and not (f.id = any (v_ids));
  update public.fixtures f set label = d.label, x = d.x, z = d.z, rotation = d.rotation
    from jsonb_to_recordset(v_draft) as d(id text, label text, x numeric, z numeric, rotation int)
    where f.workspace_id = v_ws and f.id = d.id
      and (f.label <> d.label or f.x <> d.x or f.z <> d.z or f.rotation <> d.rotation);
  insert into public.fixtures (workspace_id, id, type, prefix, label, x, z, rotation)
    select v_ws, d.id, d.type, d.prefix, d.label, d.x, d.z, d.rotation
    from jsonb_to_recordset(v_draft) as d(ord bigint, id text, type text, prefix text, label text, x numeric, z numeric, rotation int)
    where d.id in (select jsonb_array_elements_text(v_added))
    order by d.ord;
  -- slotsFor: `${prefix}-${level}-${index}`, labelled `${prefix}·${level}·${index}`
  insert into public.slots (workspace_id, id, fixture_id, label, level, slot_index)
    select v_ws, d.prefix || '-' || l || '-' || i, d.id, d.prefix || '·' || l || '·' || i, l, i
    from jsonb_to_recordset(v_draft) as d(id text, type text, prefix text)
    join public.fixture_types t on t.type = d.type
    cross join lateral generate_series(1, t.levels) as l
    cross join lateral generate_series(1, t.slots_per_level) as i
    where d.id in (select jsonb_array_elements_text(v_added));

  -- next_fixture_prefix never moves backwards, so prefixes of removed fixtures are never reused
  v_next := v_room.next_fixture_prefix;
  for r in select d.prefix from jsonb_to_recordset(v_draft) as d(prefix text) loop
    v_cand := public.next_prefix(r.prefix);
    if public.prefix_before(v_next, v_cand) then v_next := v_cand; end if;
  end loop;
  update public.rooms set layout_version = layout_version + 1, next_fixture_prefix = v_next where id = v_room.id;
  insert into public.activity_events (workspace_id, actor_id, action, operation_id, payload)
    values (v_ws, v_uid, 'LAYOUT_SAVED', p_operation_id::text,
            jsonb_build_object('added', v_added, 'removed', v_removed, 'moved', v_moved, 'renamed', v_renamed));
  return jsonb_build_object('ok', true, 'layout_version', v_room.layout_version + 1);
exception when unique_violation then
  -- same operation id raced in a concurrent call
  if exists (select 1 from public.activity_events where workspace_id = v_ws and operation_id = p_operation_id::text) then
    return jsonb_build_object('ok', true, 'duplicate', true);
  end if;
  raise;
end $$;

revoke all on function public.save_layout(jsonb, int, uuid) from public, anon;
grant execute on function public.save_layout(jsonb, int, uuid) to authenticated;
