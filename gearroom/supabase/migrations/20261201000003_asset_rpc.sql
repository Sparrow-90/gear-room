-- Gear Room: checkout / return / report issue / resolve issue.
-- Mirrors gearroom/src/domain/rules.ts (same check order and error codes).
-- Caller (auth.uid()) is always borrower / reporter / actor, inside their own workspace.
-- Locking: caller's membership row FOR SHARE (blocks a concurrent remove_member), then the asset row FOR UPDATE.

create function public.checkout_asset(p_asset_id uuid, p_operation_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_ws uuid;
  v_asset public.assets;
begin
  select workspace_id into v_ws from public.memberships where user_id = v_uid for share;
  if v_ws is null then return jsonb_build_object('ok', false, 'error', 'NOT_MEMBER'); end if;
  if p_operation_id is null then return jsonb_build_object('ok', false, 'error', 'INVALID_INPUT'); end if;
  if exists (select 1 from public.activity_events where workspace_id = v_ws and operation_id = p_operation_id::text) then
    return jsonb_build_object('ok', true, 'duplicate', true);
  end if;
  select * into v_asset from public.assets where id = p_asset_id and workspace_id = v_ws for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'UNKNOWN_ASSET'); end if;
  -- re-check under the lock: a concurrent call with the same operation id may have just committed
  if exists (select 1 from public.activity_events where workspace_id = v_ws and operation_id = p_operation_id::text) then
    return jsonb_build_object('ok', true, 'duplicate', true);
  end if;
  if v_asset.status = 'ARCHIVED' then return jsonb_build_object('ok', false, 'error', 'NOT_AVAILABLE'); end if;
  if exists (select 1 from public.issues where asset_id = v_asset.id and status = 'OPEN') then
    return jsonb_build_object('ok', false, 'error', 'OPEN_ISSUE');
  end if;
  if v_asset.status <> 'AVAILABLE' then return jsonb_build_object('ok', false, 'error', 'NOT_AVAILABLE'); end if;
  insert into public.loans (workspace_id, asset_id, borrower_id) values (v_ws, v_asset.id, v_uid);
  update public.assets set status = 'CHECKED_OUT', last_slot_id = null, version = version + 1 where id = v_asset.id;
  insert into public.activity_events (workspace_id, asset_id, actor_id, action, operation_id)
    values (v_ws, v_asset.id, v_uid, 'CHECKOUT', p_operation_id::text);
  return jsonb_build_object('ok', true);
exception when unique_violation then
  -- same operation id raced in a concurrent call
  if exists (select 1 from public.activity_events where workspace_id = v_ws and operation_id = p_operation_id::text) then
    return jsonb_build_object('ok', true, 'duplicate', true);
  end if;
  raise;
end $$;

create function public.return_asset(p_asset_id uuid, p_condition text, p_note text, p_slot_id text, p_operation_id uuid)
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

create function public.report_issue(p_asset_id uuid, p_description text, p_operation_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_ws uuid;
  v_asset public.assets;
  v_desc text := coalesce(nullif(regexp_replace(coalesce(p_description, ''), '^\s+|\s+$', '', 'g'), ''), 'Zgłoszono usterkę');
  v_issue uuid;
begin
  select workspace_id into v_ws from public.memberships where user_id = v_uid for share;
  if v_ws is null then return jsonb_build_object('ok', false, 'error', 'NOT_MEMBER'); end if;
  if p_operation_id is null then return jsonb_build_object('ok', false, 'error', 'INVALID_INPUT'); end if;
  if exists (select 1 from public.activity_events where workspace_id = v_ws and operation_id = p_operation_id::text) then
    return jsonb_build_object('ok', true, 'duplicate', true);
  end if;
  select * into v_asset from public.assets where id = p_asset_id and workspace_id = v_ws for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'UNKNOWN_ASSET'); end if;
  -- re-check under the lock: a concurrent call with the same operation id may have just committed
  if exists (select 1 from public.activity_events where workspace_id = v_ws and operation_id = p_operation_id::text) then
    return jsonb_build_object('ok', true, 'duplicate', true);
  end if;
  if v_asset.status = 'ARCHIVED' then return jsonb_build_object('ok', false, 'error', 'NOT_AVAILABLE'); end if;
  if exists (select 1 from public.issues where asset_id = v_asset.id and status = 'OPEN') then
    return jsonb_build_object('ok', false, 'error', 'ISSUE_ALREADY_OPEN');
  end if;
  insert into public.issues (workspace_id, asset_id, reporter_id, description)
    values (v_ws, v_asset.id, v_uid, v_desc) returning id into v_issue;
  update public.assets
    set status = case when status = 'AVAILABLE' then 'NEEDS_ATTENTION' else status end, version = version + 1
    where id = v_asset.id;
  insert into public.activity_events (workspace_id, asset_id, actor_id, action, operation_id, payload)
    values (v_ws, v_asset.id, v_uid, 'ISSUE_REPORTED', p_operation_id::text,
            jsonb_build_object('issueId', v_issue, 'description', v_desc));
  return jsonb_build_object('ok', true, 'issue_id', v_issue);
exception when unique_violation then
  if exists (select 1 from public.activity_events where workspace_id = v_ws and operation_id = p_operation_id::text) then
    return jsonb_build_object('ok', true, 'duplicate', true);
  end if;
  raise;
end $$;

create function public.resolve_issue(p_issue_id uuid, p_operation_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_ws uuid;
  v_role text;
  v_asset_id uuid;
  v_asset_status text;
  v_issue public.issues;
begin
  select workspace_id, role into v_ws, v_role from public.memberships where user_id = v_uid for share;
  if v_ws is null then return jsonb_build_object('ok', false, 'error', 'NOT_MEMBER'); end if;
  if p_operation_id is null then return jsonb_build_object('ok', false, 'error', 'INVALID_INPUT'); end if;
  if exists (select 1 from public.activity_events where workspace_id = v_ws and operation_id = p_operation_id::text) then
    return jsonb_build_object('ok', true, 'duplicate', true);
  end if;
  select asset_id into v_asset_id from public.issues where id = p_issue_id and workspace_id = v_ws;
  if not found then return jsonb_build_object('ok', false, 'error', 'UNKNOWN_ISSUE'); end if;
  if v_role <> 'admin' then return jsonb_build_object('ok', false, 'error', 'NOT_ADMIN'); end if;
  -- lock the asset first (same order as the other RPCs), then re-read the issue under the lock
  select status into v_asset_status from public.assets where id = v_asset_id and workspace_id = v_ws for update;
  -- re-check under the lock (see checkout_asset)
  if exists (select 1 from public.activity_events where workspace_id = v_ws and operation_id = p_operation_id::text) then
    return jsonb_build_object('ok', true, 'duplicate', true);
  end if;
  select * into v_issue from public.issues where id = p_issue_id and workspace_id = v_ws;
  if v_asset_status = 'ARCHIVED' then return jsonb_build_object('ok', false, 'error', 'NOT_AVAILABLE'); end if;
  if v_issue.status <> 'OPEN' then return jsonb_build_object('ok', false, 'error', 'UNKNOWN_ISSUE'); end if;
  if exists (select 1 from public.loans where asset_id = v_asset_id and returned_at is null) then
    return jsonb_build_object('ok', false, 'error', 'ACTIVE_LOAN');
  end if;
  update public.assets set status = 'AVAILABLE', version = version + 1 where id = v_asset_id;
  update public.issues set status = 'RESOLVED', resolved_at = now() where id = p_issue_id;
  insert into public.activity_events (workspace_id, asset_id, actor_id, action, operation_id, payload)
    values (v_ws, v_asset_id, v_uid, 'ISSUE_RESOLVED', p_operation_id::text, jsonb_build_object('issueId', p_issue_id));
  return jsonb_build_object('ok', true);
exception when unique_violation then
  if exists (select 1 from public.activity_events where workspace_id = v_ws and operation_id = p_operation_id::text) then
    return jsonb_build_object('ok', true, 'duplicate', true);
  end if;
  raise;
end $$;

revoke all on function
  public.checkout_asset(uuid, uuid), public.return_asset(uuid, text, text, text, uuid),
  public.report_issue(uuid, text, uuid), public.resolve_issue(uuid, uuid)
  from public, anon;
grant execute on function
  public.checkout_asset(uuid, uuid), public.return_asset(uuid, text, text, text, uuid),
  public.report_issue(uuid, text, uuid), public.resolve_issue(uuid, uuid)
  to authenticated;
