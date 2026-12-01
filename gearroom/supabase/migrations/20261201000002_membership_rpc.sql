-- Gear Room: organisation onboarding, invitations, invite links, member management.
-- All functions are SECURITY DEFINER, return jsonb {ok, ...} / {ok:false, error}.

-- At most one active (not revoked) invite link per workspace.
create unique index invite_links_one_active_per_workspace
  on public.invite_links (workspace_id) where revoked_at is null;

create function public.create_workspace(p_name text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_name text := btrim(coalesce(p_name, ''));
  v_ws uuid;
begin
  if v_uid is null then return jsonb_build_object('ok', false, 'error', 'NOT_MEMBER'); end if;
  if v_name = '' then return jsonb_build_object('ok', false, 'error', 'EMPTY_NAME'); end if;
  if char_length(v_name) > 80 then return jsonb_build_object('ok', false, 'error', 'INVALID_INPUT'); end if;
  if exists (select 1 from public.memberships where user_id = v_uid) then
    return jsonb_build_object('ok', false, 'error', 'ALREADY_MEMBER');
  end if;
  insert into public.workspaces (name) values (v_name) returning id into v_ws;
  insert into public.rooms (workspace_id, name) values (v_ws, 'Pokój');
  insert into public.memberships (user_id, workspace_id, role) values (v_uid, v_ws, 'admin');
  return jsonb_build_object('ok', true, 'workspace_id', v_ws);
exception when unique_violation then
  return jsonb_build_object('ok', false, 'error', 'ALREADY_MEMBER');
end $$;

create function public.pending_invitations() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('ok', true, 'invitations', coalesce(jsonb_agg(jsonb_build_object(
    'id', i.id, 'workspace_name', w.name, 'role', i.role, 'expires_at', i.expires_at
  ) order by i.created_at), '[]'::jsonb))
  from public.invitations i
  join public.workspaces w on w.id = i.workspace_id
  join auth.users u on u.id = auth.uid() and u.email_confirmed_at is not null
  where i.status = 'pending' and i.expires_at > now()
    and lower(i.email) = lower(u.email)
$$;

create function public.accept_invitation(p_invitation_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_inv public.invitations;
begin
  if v_uid is null then return jsonb_build_object('ok', false, 'error', 'INVITE_INVALID'); end if;
  select * into v_inv from public.invitations
    where id = p_invitation_id and status = 'pending' and expires_at > now()
      and lower(email) = (select lower(u.email) from auth.users u
                          where u.id = v_uid and u.email_confirmed_at is not null)
    for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'INVITE_INVALID'); end if;
  if exists (select 1 from public.memberships where user_id = v_uid) then
    return jsonb_build_object('ok', false, 'error', 'ALREADY_MEMBER');
  end if;
  insert into public.memberships (user_id, workspace_id, role) values (v_uid, v_inv.workspace_id, v_inv.role);
  update public.invitations set status = 'accepted', accepted_at = now() where id = v_inv.id;
  return jsonb_build_object('ok', true, 'workspace_id', v_inv.workspace_id);
exception when unique_violation then
  return jsonb_build_object('ok', false, 'error', 'ALREADY_MEMBER');
end $$;

create function public.join_with_code(p_token text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_link public.invite_links;
begin
  if v_uid is null then return jsonb_build_object('ok', false, 'error', 'INVITE_INVALID'); end if;
  select * into v_link from public.invite_links
    where token = p_token and revoked_at is null and expires_at > now();
  if not found then return jsonb_build_object('ok', false, 'error', 'INVITE_INVALID'); end if;
  if exists (select 1 from public.memberships where user_id = v_uid) then
    return jsonb_build_object('ok', false, 'error', 'ALREADY_MEMBER');
  end if;
  insert into public.memberships (user_id, workspace_id, role) values (v_uid, v_link.workspace_id, v_link.role);
  return jsonb_build_object('ok', true, 'workspace_id', v_link.workspace_id);
exception when unique_violation then
  return jsonb_build_object('ok', false, 'error', 'ALREADY_MEMBER');
end $$;

create function public.create_invitation(p_email text, p_role text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_ws uuid;
  v_role text;
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_id uuid;
begin
  select workspace_id, role into v_ws, v_role from public.memberships where user_id = v_uid;
  if v_ws is null then return jsonb_build_object('ok', false, 'error', 'NOT_MEMBER'); end if;
  if v_role <> 'admin' then return jsonb_build_object('ok', false, 'error', 'NOT_ADMIN'); end if;
  if char_length(v_email) > 254 or v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'
     or p_role is null or p_role not in ('admin', 'member') then
    return jsonb_build_object('ok', false, 'error', 'INVALID_INPUT');
  end if;
  if exists (select 1 from public.memberships m join public.profiles p on p.id = m.user_id
             where m.workspace_id = v_ws and lower(p.email) = v_email) then
    return jsonb_build_object('ok', false, 'error', 'ALREADY_MEMBER');
  end if;
  -- an expired pending invitation must not block a new one
  update public.invitations set status = 'revoked'
    where workspace_id = v_ws and lower(email) = v_email and status = 'pending' and expires_at <= now();
  insert into public.invitations (workspace_id, email, role, invited_by)
    values (v_ws, v_email, p_role, v_uid) returning id into v_id;
  return jsonb_build_object('ok', true, 'invitation_id', v_id);
exception when unique_violation then
  return jsonb_build_object('ok', false, 'error', 'ALREADY_INVITED');
end $$;

create function public.revoke_invitation(p_invitation_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_ws uuid;
  v_role text;
begin
  select workspace_id, role into v_ws, v_role from public.memberships where user_id = auth.uid();
  if v_ws is null then return jsonb_build_object('ok', false, 'error', 'NOT_MEMBER'); end if;
  if v_role <> 'admin' then return jsonb_build_object('ok', false, 'error', 'NOT_ADMIN'); end if;
  update public.invitations set status = 'revoked'
    where id = p_invitation_id and workspace_id = v_ws and status = 'pending';
  if not found then return jsonb_build_object('ok', false, 'error', 'INVITE_INVALID'); end if;
  return jsonb_build_object('ok', true);
end $$;

create function public.create_invite_link() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_ws uuid;
  v_role text;
  v_token text;
  v_expires timestamptz;
begin
  select workspace_id, role into v_ws, v_role from public.memberships where user_id = v_uid;
  if v_ws is null then return jsonb_build_object('ok', false, 'error', 'NOT_MEMBER'); end if;
  if v_role <> 'admin' then return jsonb_build_object('ok', false, 'error', 'NOT_ADMIN'); end if;
  -- 18 random bytes = 144 bits, base64url without padding
  v_token := translate(encode(extensions.gen_random_bytes(18), 'base64'), '+/=', '-_');
  update public.invite_links set revoked_at = now() where workspace_id = v_ws and revoked_at is null;
  insert into public.invite_links (workspace_id, token, role, created_by)
    values (v_ws, v_token, 'member', v_uid) returning expires_at into v_expires;
  return jsonb_build_object('ok', true, 'token', v_token, 'expires_at', v_expires);
end $$;

create function public.revoke_invite_link() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_ws uuid;
  v_role text;
begin
  select workspace_id, role into v_ws, v_role from public.memberships where user_id = auth.uid();
  if v_ws is null then return jsonb_build_object('ok', false, 'error', 'NOT_MEMBER'); end if;
  if v_role <> 'admin' then return jsonb_build_object('ok', false, 'error', 'NOT_ADMIN'); end if;
  update public.invite_links set revoked_at = now() where workspace_id = v_ws and revoked_at is null;
  return jsonb_build_object('ok', true);
end $$;

create function public.set_member_role(p_user_id uuid, p_role text) returns jsonb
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
  if v_target is null then return jsonb_build_object('ok', false, 'error', 'NOT_MEMBER'); end if;
  if v_target = 'admin' and p_role = 'member'
     and (select count(*) from public.memberships where workspace_id = v_ws and role = 'admin') <= 1 then
    return jsonb_build_object('ok', false, 'error', 'LAST_ADMIN');
  end if;
  update public.memberships set role = p_role where user_id = p_user_id and workspace_id = v_ws;
  return jsonb_build_object('ok', true);
end $$;

create function public.remove_member(p_user_id uuid) returns jsonb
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
  if v_target is null then return jsonb_build_object('ok', false, 'error', 'NOT_MEMBER'); end if;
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

revoke all on function
  public.create_workspace(text), public.pending_invitations(), public.accept_invitation(uuid),
  public.join_with_code(text), public.create_invitation(text, text), public.revoke_invitation(uuid),
  public.create_invite_link(), public.revoke_invite_link(), public.set_member_role(uuid, text),
  public.remove_member(uuid)
  from public, anon;
grant execute on function
  public.create_workspace(text), public.pending_invitations(), public.accept_invitation(uuid),
  public.join_with_code(text), public.create_invitation(text, text), public.revoke_invitation(uuid),
  public.create_invite_link(), public.revoke_invite_link(), public.set_member_role(uuid, text),
  public.remove_member(uuid)
  to authenticated;
