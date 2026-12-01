-- Gear Room: room layout save (admin only).
-- Mirrors gearroom/src/domain/layout.ts (saveLayout, validateLayout, fixtureShapeValid, identityValid) and
-- fixtureTypes.ts (FIXTURE_TYPES, GRID 0.5, footprint, slotsFor, nextPrefix, comparePrefix).
-- Locking: caller's membership row FOR SHARE, then the workspace row FOR NO KEY UPDATE (serialises with the slot-occupancy
-- checks of create_asset / update_asset / return_asset), then the room row FOR UPDATE (layout_version, next_fixture_prefix).
-- Fixtures and slots are always looked up by (workspace_id, id): their ids repeat across workspaces.

-- Fixture type catalogue, same values as FIXTURE_TYPES (metres). Read-only reference data.
create table public.fixture_types (
  type text primary key,
  width numeric not null check (width > 0),
  depth numeric not null check (depth > 0),
  height numeric not null check (height > 0),
  levels int not null check (levels >= 1),
  slots_per_level int not null check (slots_per_level >= 1)
);
insert into public.fixture_types (type, width, depth, height, levels, slots_per_level) values
  ('shelf',   2,   0.5, 2.1,  3, 3),
  ('cabinet', 1,   0.5, 2.0,  4, 2),
  ('table',   1.5, 1,   0.75, 1, 3),
  ('case',    1,   0.5, 0.35, 1, 2);
alter table public.fixture_types enable row level security;
create policy fixture_types_select on public.fixture_types for select to authenticated using (true);
grant select on public.fixture_types to authenticated;
alter table public.fixtures add constraint fixtures_type_fkey foreign key (type) references public.fixture_types (type);

-- loans.return_slot_id is history only. Removing a fixture removes its slots, so a finished loan that was returned to one
-- of them must not block the removal: clear the reference (only that column; the RETURN event keeps its slotId).
alter table public.loans drop constraint loans_workspace_id_return_slot_id_fkey;
alter table public.loans add constraint loans_workspace_id_return_slot_id_fkey
  foreign key (workspace_id, return_slot_id) references public.slots (workspace_id, id) on delete set null (return_slot_id);

-- nextPrefix: spreadsheet-column order A…Z, AA, AB…, AZ, BA…
create function public.next_prefix(p text) returns text
language plpgsql immutable set search_path = '' as $$
declare
  v_i int := length(p);
  v_tail text := '';
begin
  while v_i >= 1 and substr(p, v_i, 1) = 'Z' loop
    v_tail := 'A' || v_tail;
    v_i := v_i - 1;
  end loop;
  if v_i < 1 then return 'A' || v_tail; end if;
  return substr(p, 1, v_i - 1) || chr(ascii(substr(p, v_i, 1)) + 1) || v_tail;
end $$;
revoke all on function public.next_prefix(text) from public, anon, authenticated;

-- comparePrefix(a, b) < 0: shorter first, then alphabetical (byte order).
create function public.prefix_before(a text, b text) returns boolean
language sql immutable set search_path = '' as $$
  select length(a) < length(b) or (length(a) = length(b) and a collate "C" < b collate "C")
$$;
revoke all on function public.prefix_before(text, text) from public, anon, authenticated;

-- p_fixtures: [{id, type, prefix, label, x, z, rotation}] — the whole draft layout, as the client's Fixture[].
-- Check order as saveLayout: duplicate operation → NOT_ADMIN → LAYOUT_CONFLICT → shape and identity (INVALID_LAYOUT
-- without issues) → validation (INVALID_LAYOUT with issues). Result: {ok, layout_version}.
-- Orders the DB cannot take from the draft: existing fixtures by prefix (comparePrefix), assets by asset code.
create function public.save_layout(p_fixtures jsonb, p_expected_version int, p_operation_id uuid) returns jsonb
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
    -- snapToGrid(f) = f: the footprint's edges lie on the 0.5 m grid
    if (v_x - v_sx / 2) % 0.5 <> 0 or (v_z - v_sz / 2) % 0.5 <> 0 then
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

  -- validateLayout: per fixture OUT_OF_ROOM then EMPTY_NAME, then OVERLAP pairs, DUPLICATE_NAME, REMOVED_WITH_ASSETS.
  -- Touching edges (fixture–fixture or fixture–wall) are fine.
  v_half_w := v_room.grid_width / 2;
  v_half_d := v_room.grid_depth / 2;
  for r in select * from jsonb_to_recordset(v_draft)
             as d(ord bigint, id text, label text, min_x numeric, max_x numeric, min_z numeric, max_z numeric)
           order by d.ord loop
    if r.min_x < -v_half_w or r.max_x > v_half_w or r.min_z < -v_half_d or r.max_z > v_half_d then
      v_issues := v_issues || jsonb_build_array(jsonb_build_object('code', 'OUT_OF_ROOM', 'fixtureId', r.id));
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
