-- Gear Room (stage 3d): a target that is not a member of the caller's workspace (removed meanwhile, another
-- organisation, unknown id) is reported as MEMBER_GONE, not NOT_MEMBER. NOT_MEMBER stays reserved for the caller
-- having lost membership: the client treats it as "you were removed" and leaves the organisation.
-- Everything else (locking order, SECURITY DEFINER, search_path, checks) is unchanged from 000002.

create or replace function public.set_member_role(p_user_id uuid, p_role text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_ws uuid;
  v_role text;
  v_target text;
begin
  select workspace_id into v_ws from public.memberships where user_id = auth.uid();
  if v_ws is null then return jsonb_build_object('ok', false, 'error', 'NOT_MEMBER'); end if;
  -- lock admins, actor and target in a consistent order, then re-read the actor's role
  perform 1 from public.memberships
    where workspace_id = v_ws and (role = 'admin' or user_id in (auth.uid(), p_user_id))
    order by user_id for update;
  select role into v_role from public.memberships where user_id = auth.uid() and workspace_id = v_ws;
  if v_role is null then return jsonb_build_object('ok', false, 'error', 'NOT_MEMBER'); end if;
  if v_role <> 'admin' then return jsonb_build_object('ok', false, 'error', 'NOT_ADMIN'); end if;
  if p_role is null or p_role not in ('admin', 'member') then
    return jsonb_build_object('ok', false, 'error', 'INVALID_INPUT');
  end if;
  select role into v_target from public.memberships where user_id = p_user_id and workspace_id = v_ws;
  if v_target is null then return jsonb_build_object('ok', false, 'error', 'MEMBER_GONE'); end if;
  if v_target = 'admin' and p_role = 'member'
     and (select count(*) from public.memberships where workspace_id = v_ws and role = 'admin') <= 1 then
    return jsonb_build_object('ok', false, 'error', 'LAST_ADMIN');
  end if;
  update public.memberships set role = p_role where user_id = p_user_id and workspace_id = v_ws;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.remove_member(p_user_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_ws uuid;
  v_role text;
  v_target text;
begin
  select workspace_id into v_ws from public.memberships where user_id = auth.uid();
  if v_ws is null then return jsonb_build_object('ok', false, 'error', 'NOT_MEMBER'); end if;
  perform 1 from public.memberships
    where workspace_id = v_ws and (role = 'admin' or user_id in (auth.uid(), p_user_id))
    order by user_id for update;
  select role into v_role from public.memberships where user_id = auth.uid() and workspace_id = v_ws;
  if v_role is null then return jsonb_build_object('ok', false, 'error', 'NOT_MEMBER'); end if;
  if v_role <> 'admin' then return jsonb_build_object('ok', false, 'error', 'NOT_ADMIN'); end if;
  select role into v_target from public.memberships where user_id = p_user_id and workspace_id = v_ws;
  if v_target is null then return jsonb_build_object('ok', false, 'error', 'MEMBER_GONE'); end if;
  if v_target = 'admin'
     and (select count(*) from public.memberships where workspace_id = v_ws and role = 'admin') <= 1 then
    return jsonb_build_object('ok', false, 'error', 'LAST_ADMIN');
  end if;
  if exists (select 1 from public.loans where workspace_id = v_ws and borrower_id = p_user_id and returned_at is null) then
    return jsonb_build_object('ok', false, 'error', 'HAS_LOANS');
  end if;
  delete from public.memberships where user_id = p_user_id and workspace_id = v_ws;
  return jsonb_build_object('ok', true);
end $$;

revoke all on function public.set_member_role(uuid, text), public.remove_member(uuid) from public, anon;
grant execute on function public.set_member_role(uuid, text), public.remove_member(uuid) to authenticated;
