-- Gear Room: return_asset takes the workspace lock before its slot-occupancy check.
-- Before this, an admin returning to another slot checked occupancy without the workspace lock and could race
-- create_asset / update_asset / save_layout into two assets in one slot (or an asset in a removed slot).
--
-- Global lock order of the asset, catalog and layout RPCs (always in this order, each step optional):
--   1. caller's membership row          FOR SHARE
--   2. workspace row                    FOR UPDATE (create/update_asset) or FOR NO KEY UPDATE (return_asset, save_layout)
--   3. room row                         FOR UPDATE (save_layout)
--   4. asset row                        FOR UPDATE
-- The workspace lock serialises everything that checks or changes slot occupancy, the asset code counter and the layout.
-- Membership RPCs (000002) lock only membership rows, several at once in user_id order, and nothing after them; the
-- RPCs above lock only the caller's own membership row. So no lock cycle can form between any two RPCs.
-- return_asset takes it whenever a slot is given (p_slot_id not null), before the asset lock: whether the slot really
-- changes is only known after reading the asset, and taking the workspace lock after the asset lock would invert the order.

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
