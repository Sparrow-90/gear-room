-- P3b: wall hanger fixture ('hanger', slots of kind 'hook'), light stand category ('light_stand') and the slot mount rule.
-- Mirrors gearroom/src/domain/fixtureTypes.ts (FIXTURE_TYPES.hanger, mount), mounts.ts (CATEGORY_MOUNTS, slotAccepts,
-- onWall), catalog.ts (checkSlot, createAsset, updateAsset), rules.ts (returnAsset) and layout.ts (validateLayout).
-- Recreated from their latest definitions, otherwise identical (locking, idempotency, error codes, grants):
--   create_asset, update_asset  ← 20261205000015_headphones.sql
--   return_asset                ← 20261201000006_return_asset_lock.sql
--   save_layout                 ← 20261201000005_layout_rpc.sql
-- Slot check order everywhere: UNKNOWN_SLOT → SLOT_MOUNT_MISMATCH → SLOT_OCCUPIED.
-- Existing rows need no migration: they hold only shelf categories on shelf fixtures.

-- Kind of every slot of a fixture type (FixtureTypeSpec.mount).
alter table public.fixture_types add column mount text not null default 'shelf' check (mount in ('shelf', 'hook'));
alter table public.fixture_types alter column mount drop default;
insert into public.fixture_types (type, width, depth, height, levels, slots_per_level, mount) values
  ('hanger', 1.5, 0.3, 2.0, 1, 6, 'hook');

alter table public.fixtures drop constraint fixtures_type_check;
alter table public.fixtures add constraint fixtures_type_check check (type in ('shelf', 'cabinet', 'table', 'case', 'hanger'));

alter table public.assets drop constraint assets_category_check;
alter table public.assets add constraint assets_category_check check (category in
  ('camera', 'lens', 'microphone', 'wireless', 'headphones', 'light', 'light_stand', 'tripod', 'battery', 'recorder', 'accessory'));

-- slotMount: the kind of a slot, from its fixture's type; null when the slot is unknown in the workspace.
create function public.slot_mount(p_ws uuid, p_slot text) returns text
language sql stable security definer set search_path = '' as $$
  select t.mount
  from public.slots s
  join public.fixtures f on f.workspace_id = s.workspace_id and f.id = s.fixture_id
  join public.fixture_types t on t.type = f.type
  where s.workspace_id = p_ws and s.id = p_slot
$$;
revoke all on function public.slot_mount(uuid, text) from public, anon, authenticated;

-- CATEGORY_MOUNTS: light_stand hangs from a hook, every other category rests on a shelf.
create function public.category_mounts(p_category text) returns text[]
language sql immutable set search_path = '' as $$
  select case when p_category = 'light_stand' then array['hook'] else array['shelf'] end
$$;
revoke all on function public.category_mounts(text) from public, anon, authenticated;

-- slotAccepts: an unknown slot accepts nothing (false, never null).
create function public.slot_accepts(p_ws uuid, p_slot text, p_category text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(public.slot_mount(p_ws, p_slot) = any (public.category_mounts(p_category)), false)
$$;
revoke all on function public.slot_accepts(uuid, text, text) from public, anon, authenticated;

create or replace function public.create_asset(
  p_name text, p_category text, p_serial text, p_home_slot_id text, p_operation_id uuid
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_ws uuid;
  v_role text;
  v_name text := regexp_replace(coalesce(p_name, ''), '^\s+|\s+$', '', 'g');
  v_serial text := nullif(regexp_replace(coalesce(p_serial, ''), '^\s+|\s+$', '', 'g'), '');
  v_n int;
  v_code text;
  v_id uuid;
begin
  select workspace_id, role into v_ws, v_role from public.memberships where user_id = v_uid for share;
  if v_ws is null then return jsonb_build_object('ok', false, 'error', 'NOT_MEMBER'); end if;
  if p_operation_id is null then return jsonb_build_object('ok', false, 'error', 'INVALID_INPUT'); end if;
  if exists (select 1 from public.activity_events where workspace_id = v_ws and operation_id = p_operation_id::text) then
    return jsonb_build_object('ok', true, 'duplicate', true);
  end if;
  if v_role <> 'admin' then return jsonb_build_object('ok', false, 'error', 'NOT_ADMIN'); end if;
  if p_category is null or p_category not in
     ('camera', 'lens', 'microphone', 'wireless', 'headphones', 'light', 'light_stand', 'tripod', 'battery', 'recorder', 'accessory') then
    return jsonb_build_object('ok', false, 'error', 'INVALID_INPUT');
  end if;
  if v_name = '' then return jsonb_build_object('ok', false, 'error', 'EMPTY_NAME'); end if;

  select next_asset_number into v_n from public.workspaces where id = v_ws for update;
  -- re-check under the lock: a concurrent call with the same operation id may have just committed
  if exists (select 1 from public.activity_events where workspace_id = v_ws and operation_id = p_operation_id::text) then
    return jsonb_build_object('ok', true, 'duplicate', true);
  end if;
  if p_home_slot_id is null or not exists (select 1 from public.slots where workspace_id = v_ws and id = p_home_slot_id) then
    return jsonb_build_object('ok', false, 'error', 'UNKNOWN_SLOT');
  end if;
  if not public.slot_accepts(v_ws, p_home_slot_id, p_category) then
    return jsonb_build_object('ok', false, 'error', 'SLOT_MOUNT_MISMATCH');
  end if;
  if exists (select 1 from public.assets a
             where a.workspace_id = v_ws and a.status <> 'ARCHIVED'
               and (a.home_slot_id = p_home_slot_id or a.last_slot_id = p_home_slot_id)) then
    return jsonb_build_object('ok', false, 'error', 'SLOT_OCCUPIED');
  end if;

  -- counter only moves on success and never goes back, so archived assets keep their codes reserved
  v_code := 'GR-' || case when v_n < 10000 then lpad(v_n::text, 4, '0') else v_n::text end;
  update public.workspaces set next_asset_number = v_n + 1 where id = v_ws;
  insert into public.assets (workspace_id, asset_code, name, category, serial, home_slot_id, last_slot_id)
    values (v_ws, v_code, v_name, p_category, v_serial, p_home_slot_id, p_home_slot_id)
    returning id into v_id;
  insert into public.activity_events (workspace_id, asset_id, actor_id, action, operation_id, payload)
    values (v_ws, v_id, v_uid, 'ASSET_CREATED', p_operation_id::text,
            jsonb_build_object('assetCode', v_code, 'homeSlotId', p_home_slot_id));
  return jsonb_build_object('ok', true, 'asset_id', v_id, 'asset_code', v_code);
exception when unique_violation then
  -- same operation id raced in a concurrent call
  if exists (select 1 from public.activity_events where workspace_id = v_ws and operation_id = p_operation_id::text) then
    return jsonb_build_object('ok', true, 'duplicate', true);
  end if;
  raise;
end $$;

create or replace function public.update_asset(p_asset_id uuid, p_patch jsonb, p_operation_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_ws uuid;
  v_role text;
  v_asset public.assets;
  v_name text;
  v_category text;
  v_serial text;
  v_home text;
  v_last text;
  v_changes jsonb := '[]'::jsonb;
begin
  select workspace_id, role into v_ws, v_role from public.memberships where user_id = v_uid for share;
  if v_ws is null then return jsonb_build_object('ok', false, 'error', 'NOT_MEMBER'); end if;
  if p_operation_id is null or p_patch is null or jsonb_typeof(p_patch) <> 'object' then
    return jsonb_build_object('ok', false, 'error', 'INVALID_INPUT');
  end if;
  if exists (select 1 from public.activity_events where workspace_id = v_ws and operation_id = p_operation_id::text) then
    return jsonb_build_object('ok', true, 'duplicate', true);
  end if;
  if v_role <> 'admin' then return jsonb_build_object('ok', false, 'error', 'NOT_ADMIN'); end if;
  perform 1 from public.workspaces where id = v_ws for update;
  select * into v_asset from public.assets where id = p_asset_id and workspace_id = v_ws for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'UNKNOWN_ASSET'); end if;
  -- re-check under the lock (see create_asset)
  if exists (select 1 from public.activity_events where workspace_id = v_ws and operation_id = p_operation_id::text) then
    return jsonb_build_object('ok', true, 'duplicate', true);
  end if;
  if v_asset.status = 'ARCHIVED' then return jsonb_build_object('ok', false, 'error', 'NOT_AVAILABLE'); end if;

  -- patch keys: name, category, serial, homeSlotId (a missing key means "leave as is"; other keys are ignored)
  if p_patch ? 'category' and (jsonb_typeof(p_patch->'category') <> 'string' or (p_patch->>'category') not in
     ('camera', 'lens', 'microphone', 'wireless', 'headphones', 'light', 'light_stand', 'tripod', 'battery', 'recorder', 'accessory')) then
    return jsonb_build_object('ok', false, 'error', 'INVALID_INPUT');
  end if;
  if p_patch ? 'name' and jsonb_typeof(p_patch->'name') <> 'string' then
    return jsonb_build_object('ok', false, 'error', 'INVALID_INPUT');
  end if;
  if p_patch ? 'serial' and jsonb_typeof(p_patch->'serial') not in ('string', 'null') then
    return jsonb_build_object('ok', false, 'error', 'INVALID_INPUT');
  end if;
  if p_patch ? 'homeSlotId' and jsonb_typeof(p_patch->'homeSlotId') not in ('string', 'null') then
    return jsonb_build_object('ok', false, 'error', 'INVALID_INPUT');
  end if;

  v_name := v_asset.name;
  v_category := v_asset.category;
  v_serial := v_asset.serial;
  v_home := v_asset.home_slot_id;
  v_last := v_asset.last_slot_id;

  if p_patch ? 'name' then
    v_name := regexp_replace(p_patch->>'name', '^\s+|\s+$', '', 'g');
    if v_name = '' then return jsonb_build_object('ok', false, 'error', 'EMPTY_NAME'); end if;
  end if;
  if p_patch ? 'category' then v_category := p_patch->>'category'; end if;
  if p_patch ? 'serial' then
    v_serial := nullif(regexp_replace(coalesce(p_patch->>'serial', ''), '^\s+|\s+$', '', 'g'), '');
  end if;
  if p_patch ? 'homeSlotId' and (p_patch->>'homeSlotId') is distinct from v_asset.home_slot_id then
    v_home := p_patch->>'homeSlotId';
    if v_home is null or not exists (select 1 from public.slots where workspace_id = v_ws and id = v_home) then
      return jsonb_build_object('ok', false, 'error', 'UNKNOWN_SLOT');
    end if;
    -- against the effective category (patch.category ?? asset.category)
    if not public.slot_accepts(v_ws, v_home, v_category) then
      return jsonb_build_object('ok', false, 'error', 'SLOT_MOUNT_MISMATCH');
    end if;
    if exists (select 1 from public.assets a
               where a.workspace_id = v_ws and a.id <> v_asset.id and a.status <> 'ARCHIVED'
                 and (a.home_slot_id = v_home or a.last_slot_id = v_home)) then
      return jsonb_build_object('ok', false, 'error', 'SLOT_OCCUPIED');
    end if;
    -- moving the home also moves the last slot, unless the asset is checked out (it is nowhere then)
    if v_asset.status <> 'CHECKED_OUT' then v_last := v_home; end if;
  elsif v_category is distinct from v_asset.category and v_asset.home_slot_id is not null
        and not public.slot_accepts(v_ws, v_asset.home_slot_id, v_category) then
    -- category change that keeps the home: the home must take the new category. No last_slot_id check: a checked-out
    -- asset whose category and home changed together keeps a last slot of the old kind until its return.
    return jsonb_build_object('ok', false, 'error', 'SLOT_MOUNT_MISMATCH');
  end if;

  if v_name is distinct from v_asset.name then v_changes := v_changes || '"name"'::jsonb; end if;
  if v_category is distinct from v_asset.category then v_changes := v_changes || '"category"'::jsonb; end if;
  if v_serial is distinct from v_asset.serial then v_changes := v_changes || '"serial"'::jsonb; end if;
  if v_home is distinct from v_asset.home_slot_id then v_changes := v_changes || '"homeSlotId"'::jsonb; end if;
  -- a patch with no effective change is a no-op: no write, no event, no version bump (ruling R4)
  if jsonb_array_length(v_changes) = 0 then return jsonb_build_object('ok', true); end if;

  update public.assets
    set name = v_name, category = v_category, serial = v_serial, home_slot_id = v_home, last_slot_id = v_last,
        version = version + 1
    where id = v_asset.id;
  insert into public.activity_events (workspace_id, asset_id, actor_id, action, operation_id, payload)
    values (v_ws, v_asset.id, v_uid, 'ASSET_UPDATED', p_operation_id::text, jsonb_build_object('changes', v_changes));
  return jsonb_build_object('ok', true);
exception when unique_violation then
  if exists (select 1 from public.activity_events where workspace_id = v_ws and operation_id = p_operation_id::text) then
    return jsonb_build_object('ok', true, 'duplicate', true);
  end if;
  raise;
end $$;

revoke all on function public.create_asset(text, text, text, text, uuid), public.update_asset(uuid, jsonb, uuid)
  from public, anon;
grant execute on function public.create_asset(text, text, text, text, uuid), public.update_asset(uuid, jsonb, uuid)
  to authenticated;

create or replace function public.return_asset(p_asset_id uuid, p_condition text, p_note text, p_slot_id text, p_operation_id uuid)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_ws uuid;
  v_role text;
  v_asset public.assets;
  v_loan public.loans;
  v_slot text;
  v_note text := nullif(regexp_replace(coalesce(p_note, ''), '^\s+|\s+$', '', 'g'), '');
  v_existing boolean;
  v_needs boolean;
  v_payload jsonb;
begin
  select workspace_id, role into v_ws, v_role from public.memberships where user_id = v_uid for share;
  if v_ws is null then return jsonb_build_object('ok', false, 'error', 'NOT_MEMBER'); end if;
  if p_operation_id is null or p_condition is null or p_condition not in ('OK', 'NEEDS_ATTENTION') then
    return jsonb_build_object('ok', false, 'error', 'INVALID_INPUT');
  end if;
  if exists (select 1 from public.activity_events where workspace_id = v_ws and operation_id = p_operation_id::text) then
    return jsonb_build_object('ok', true, 'duplicate', true);
  end if;
  -- a given slot may differ from home: take the workspace lock now (step 2), before the asset lock (step 4)
  if p_slot_id is not null then
    perform 1 from public.workspaces where id = v_ws for no key update;
  end if;
  select * into v_asset from public.assets where id = p_asset_id and workspace_id = v_ws for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'UNKNOWN_ASSET'); end if;
  -- re-check under the lock: a concurrent call with the same operation id may have just committed
  if exists (select 1 from public.activity_events where workspace_id = v_ws and operation_id = p_operation_id::text) then
    return jsonb_build_object('ok', true, 'duplicate', true);
  end if;
  select * into v_loan from public.loans where asset_id = v_asset.id and returned_at is null;
  if not found then return jsonb_build_object('ok', false, 'error', 'NO_ACTIVE_LOAN'); end if;
  if v_loan.borrower_id <> v_uid and v_role <> 'admin' then
    return jsonb_build_object('ok', false, 'error', 'NOT_BORROWER');
  end if;
  v_slot := coalesce(p_slot_id, v_asset.home_slot_id);
  if v_slot is distinct from v_asset.home_slot_id then
    if v_role <> 'admin' then return jsonb_build_object('ok', false, 'error', 'SLOT_CHANGE_REQUIRES_ADMIN'); end if;
    if v_slot is null or not exists (select 1 from public.slots where workspace_id = v_ws and id = v_slot) then
      return jsonb_build_object('ok', false, 'error', 'UNKNOWN_SLOT');
    end if;
    if not public.slot_accepts(v_ws, v_slot, v_asset.category) then
      return jsonb_build_object('ok', false, 'error', 'SLOT_MOUNT_MISMATCH');
    end if;
    if exists (select 1 from public.assets a
               where a.workspace_id = v_ws and a.id <> v_asset.id and a.status <> 'ARCHIVED'
                 and (a.home_slot_id = v_slot or a.last_slot_id = v_slot)) then
      return jsonb_build_object('ok', false, 'error', 'SLOT_OCCUPIED');
    end if;
  end if;

  v_existing := exists (select 1 from public.issues where asset_id = v_asset.id and status = 'OPEN');
  if p_condition = 'NEEDS_ATTENTION' and not v_existing then
    insert into public.issues (workspace_id, asset_id, reporter_id, description)
      values (v_ws, v_asset.id, v_uid, coalesce(v_note, 'Zgłoszono przy zwrocie'));
  end if;
  v_needs := p_condition = 'NEEDS_ATTENTION' or v_existing;
  v_payload := jsonb_build_object('condition', p_condition, 'slotId', v_slot);
  if v_loan.borrower_id <> v_uid then v_payload := v_payload || jsonb_build_object('onBehalfOf', v_loan.borrower_id); end if;
  if p_condition = 'NEEDS_ATTENTION' and v_existing and v_note is not null then
    v_payload := v_payload || jsonb_build_object('note', v_note);
  end if;

  update public.assets
    set status = case when v_needs then 'NEEDS_ATTENTION' else 'AVAILABLE' end,
        last_slot_id = v_slot, version = version + 1
    where id = v_asset.id;
  update public.loans set returned_at = now(), return_slot_id = v_slot where id = v_loan.id;
  insert into public.activity_events (workspace_id, asset_id, actor_id, action, operation_id, payload)
    values (v_ws, v_asset.id, v_uid, 'RETURN', p_operation_id::text, v_payload);
  return jsonb_build_object('ok', true);
exception when unique_violation then
  if exists (select 1 from public.activity_events where workspace_id = v_ws and operation_id = p_operation_id::text) then
    return jsonb_build_object('ok', true, 'duplicate', true);
  end if;
  raise;
end $$;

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
    -- onWall (mounts.ts): a hanger's back edge on the back wall (rotation 0) or the left wall (rotation 90)
    if r.type = 'hanger' and not coalesce(
         (r.rotation = 0 and abs(r.min_z + v_half_d) < 0.000001) or (r.rotation = 90 and abs(r.min_x + v_half_w) < 0.000001),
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
