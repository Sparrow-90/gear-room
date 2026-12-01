-- Gear Room: asset catalog (create / update / archive). Admin only.
-- Mirrors gearroom/src/domain/catalog.ts (same check order and error codes).
-- Locking order everywhere: caller's membership row FOR SHARE, then (create/update) the workspace row FOR UPDATE,
-- then the asset row FOR UPDATE. The workspace lock serialises slot-occupancy checks and the asset code counter.
-- Slots are always looked up by (workspace_id, id): slot ids repeat across workspaces.

create function public.create_asset(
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
     ('camera', 'lens', 'microphone', 'wireless', 'light', 'tripod', 'battery', 'recorder', 'accessory') then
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

create function public.update_asset(p_asset_id uuid, p_patch jsonb, p_operation_id uuid) returns jsonb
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
     ('camera', 'lens', 'microphone', 'wireless', 'light', 'tripod', 'battery', 'recorder', 'accessory')) then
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
    if exists (select 1 from public.assets a
               where a.workspace_id = v_ws and a.id <> v_asset.id and a.status <> 'ARCHIVED'
                 and (a.home_slot_id = v_home or a.last_slot_id = v_home)) then
      return jsonb_build_object('ok', false, 'error', 'SLOT_OCCUPIED');
    end if;
    -- moving the home also moves the last slot, unless the asset is checked out (it is nowhere then)
    if v_asset.status <> 'CHECKED_OUT' then v_last := v_home; end if;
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

create function public.archive_asset(p_asset_id uuid, p_operation_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_ws uuid;
  v_role text;
  v_asset public.assets;
  v_issue uuid;
  v_payload jsonb;
begin
  select workspace_id, role into v_ws, v_role from public.memberships where user_id = v_uid for share;
  if v_ws is null then return jsonb_build_object('ok', false, 'error', 'NOT_MEMBER'); end if;
  if p_operation_id is null then return jsonb_build_object('ok', false, 'error', 'INVALID_INPUT'); end if;
  if exists (select 1 from public.activity_events where workspace_id = v_ws and operation_id = p_operation_id::text) then
    return jsonb_build_object('ok', true, 'duplicate', true);
  end if;
  if v_role <> 'admin' then return jsonb_build_object('ok', false, 'error', 'NOT_ADMIN'); end if;
  select * into v_asset from public.assets where id = p_asset_id and workspace_id = v_ws for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'UNKNOWN_ASSET'); end if;
  -- re-check under the lock (see create_asset)
  if exists (select 1 from public.activity_events where workspace_id = v_ws and operation_id = p_operation_id::text) then
    return jsonb_build_object('ok', true, 'duplicate', true);
  end if;
  if v_asset.status = 'ARCHIVED' then return jsonb_build_object('ok', false, 'error', 'NOT_AVAILABLE'); end if;
  if v_asset.status = 'CHECKED_OUT'
     or exists (select 1 from public.loans where asset_id = v_asset.id and returned_at is null) then
    return jsonb_build_object('ok', false, 'error', 'ACTIVE_LOAN');
  end if;

  v_payload := jsonb_build_object('formerSlotId', v_asset.home_slot_id);
  select id into v_issue from public.issues where asset_id = v_asset.id and status = 'OPEN';
  if v_issue is not null then
    update public.issues set status = 'RESOLVED', resolved_at = now() where id = v_issue;
    v_payload := v_payload || jsonb_build_object('resolvedIssueId', v_issue);
  end if;
  update public.assets
    set status = 'ARCHIVED', home_slot_id = null, last_slot_id = null, version = version + 1
    where id = v_asset.id;
  insert into public.activity_events (workspace_id, asset_id, actor_id, action, operation_id, payload)
    values (v_ws, v_asset.id, v_uid, 'ASSET_ARCHIVED', p_operation_id::text, v_payload);
  return jsonb_build_object('ok', true);
exception when unique_violation then
  if exists (select 1 from public.activity_events where workspace_id = v_ws and operation_id = p_operation_id::text) then
    return jsonb_build_object('ok', true, 'duplicate', true);
  end if;
  raise;
end $$;

revoke all on function
  public.create_asset(text, text, text, text, uuid), public.update_asset(uuid, jsonb, uuid),
  public.archive_asset(uuid, uuid)
  from public, anon;
grant execute on function
  public.create_asset(text, text, text, text, uuid), public.update_asset(uuid, jsonb, uuid),
  public.archive_asset(uuid, uuid)
  to authenticated;
