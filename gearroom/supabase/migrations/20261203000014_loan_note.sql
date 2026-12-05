-- P2: optional, editable note on a loan (e.g. who the gear is for, until when, contact).
-- The note lives on the loan, so a returned loan keeps it and a new loan starts without one.
-- Normalisation: trim leading/trailing ASCII whitespace [ \t\n\r\f\v] (same class as the demo's normalizeNote;
-- PG's \s would also match non-ASCII spaces such as U+3000), empty → null.
-- Limit: 200 characters counted as code points (char_length), longer → INVALID_INPUT.

alter table public.loans
  add column note text,
  add column note_updated_at timestamptz,
  add column note_updated_by uuid references public.profiles (id);

alter table public.activity_events drop constraint activity_events_action_check;
alter table public.activity_events add constraint activity_events_action_check check (action in
  ('CHECKOUT', 'RETURN', 'ISSUE_REPORTED', 'ISSUE_RESOLVED',
   'LAYOUT_SAVED', 'ASSET_CREATED', 'ASSET_UPDATED', 'ASSET_ARCHIVED', 'LOAN_NOTE_UPDATED'));

-- checkout_asset gains an optional note. Logic and check order as in 20261201000003; the note is validated after the
-- operation id check and before the asset lock. The old 2-argument calls keep working through the default.
drop function public.checkout_asset(uuid, uuid);

create function public.checkout_asset(p_asset_id uuid, p_operation_id uuid, p_note text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_ws uuid;
  v_asset public.assets;
  v_note text;
begin
  select workspace_id into v_ws from public.memberships where user_id = v_uid for share;
  if v_ws is null then return jsonb_build_object('ok', false, 'error', 'NOT_MEMBER'); end if;
  if p_operation_id is null then return jsonb_build_object('ok', false, 'error', 'INVALID_INPUT'); end if;
  v_note := nullif(regexp_replace(coalesce(p_note, ''), '^[ \t\n\r\f\v]+|[ \t\n\r\f\v]+$', '', 'g'), '');
  if char_length(v_note) > 200 then return jsonb_build_object('ok', false, 'error', 'INVALID_INPUT'); end if;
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
  insert into public.loans (workspace_id, asset_id, borrower_id, note, note_updated_at, note_updated_by)
    values (v_ws, v_asset.id, v_uid, v_note,
            case when v_note is not null then now() end,
            case when v_note is not null then v_uid end);
  update public.assets set status = 'CHECKED_OUT', last_slot_id = null, version = version + 1 where id = v_asset.id;
  -- without a note the payload stays as before (null): no 'note' key
  insert into public.activity_events (workspace_id, asset_id, actor_id, action, operation_id, payload)
    values (v_ws, v_asset.id, v_uid, 'CHECKOUT', p_operation_id::text,
            case when v_note is not null then jsonb_build_object('note', v_note) end);
  return jsonb_build_object('ok', true);
exception when unique_violation then
  -- same operation id raced in a concurrent call
  if exists (select 1 from public.activity_events where workspace_id = v_ws and operation_id = p_operation_id::text) then
    return jsonb_build_object('ok', true, 'duplicate', true);
  end if;
  raise;
end $$;

-- Sets (or clears, with an empty note) the note of the asset's active loan. Allowed for the borrower and for admins.
-- Saving the same text (after normalisation) succeeds without writing anything.
create function public.set_loan_note(p_asset_id uuid, p_note text, p_operation_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_ws uuid;
  v_role text;
  v_asset public.assets;
  v_loan public.loans;
  v_note text := nullif(regexp_replace(coalesce(p_note, ''), '^[ \t\n\r\f\v]+|[ \t\n\r\f\v]+$', '', 'g'), '');
begin
  select workspace_id, role into v_ws, v_role from public.memberships where user_id = v_uid for share;
  if v_ws is null then return jsonb_build_object('ok', false, 'error', 'NOT_MEMBER'); end if;
  if p_operation_id is null or char_length(v_note) > 200 then
    return jsonb_build_object('ok', false, 'error', 'INVALID_INPUT');
  end if;
  if exists (select 1 from public.activity_events where workspace_id = v_ws and operation_id = p_operation_id::text) then
    return jsonb_build_object('ok', true, 'duplicate', true);
  end if;
  -- the asset lock serialises this with checkout/return of the same asset
  select * into v_asset from public.assets where id = p_asset_id and workspace_id = v_ws for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'UNKNOWN_ASSET'); end if;
  -- re-check under the lock (see checkout_asset)
  if exists (select 1 from public.activity_events where workspace_id = v_ws and operation_id = p_operation_id::text) then
    return jsonb_build_object('ok', true, 'duplicate', true);
  end if;
  select * into v_loan from public.loans where asset_id = v_asset.id and returned_at is null;
  if not found then return jsonb_build_object('ok', false, 'error', 'NO_ACTIVE_LOAN'); end if;
  if v_loan.borrower_id <> v_uid and v_role <> 'admin' then
    return jsonb_build_object('ok', false, 'error', 'NOT_BORROWER');
  end if;
  if v_loan.note is not distinct from v_note then return jsonb_build_object('ok', true, 'unchanged', true); end if;
  update public.loans set note = v_note, note_updated_at = now(), note_updated_by = v_uid where id = v_loan.id;
  insert into public.activity_events (workspace_id, asset_id, actor_id, action, operation_id, payload)
    values (v_ws, v_asset.id, v_uid, 'LOAN_NOTE_UPDATED', p_operation_id::text,
            jsonb_build_object('loanId', v_loan.id, 'before', v_loan.note, 'after', v_note));
  return jsonb_build_object('ok', true);
exception when unique_violation then
  if exists (select 1 from public.activity_events where workspace_id = v_ws and operation_id = p_operation_id::text) then
    return jsonb_build_object('ok', true, 'duplicate', true);
  end if;
  raise;
end $$;

revoke all on function public.checkout_asset(uuid, uuid, text), public.set_loan_note(uuid, text, uuid) from public, anon;
grant execute on function public.checkout_asset(uuid, uuid, text), public.set_loan_note(uuid, text, uuid) to authenticated;
