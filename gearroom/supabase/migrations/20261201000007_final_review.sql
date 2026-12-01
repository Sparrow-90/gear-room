-- Gear Room: final-review hardening for stage 3a.

-- 1. New functions in public are not executable by clients until a migration grants it explicitly.
--    Migrations create functions as postgres; Supabase's default ACL for postgres in public grants EXECUTE to anon and
--    authenticated, and PostgreSQL grants EXECUTE to PUBLIC on every new function.
alter default privileges for role postgres in schema public revoke execute on functions from anon, authenticated;
alter default privileges for role postgres revoke execute on functions from public;

-- 2. create_invite_link under concurrent admins: lock the workspace row (lock order step 2, see 000006) so two calls
--    serialise and the second one's UPDATE (new snapshot per statement) revokes the first one's link. Backstop: if the
--    one-active-link index still fires, revoke again and retry once with a fresh token instead of raising 23505.
create or replace function public.create_invite_link() returns jsonb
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
  perform 1 from public.workspaces where id = v_ws for no key update;
  -- 18 random bytes = 144 bits, base64url without padding
  v_token := translate(encode(extensions.gen_random_bytes(18), 'base64'), '+/=', '-_');
  update public.invite_links set revoked_at = now() where workspace_id = v_ws and revoked_at is null;
  begin
    insert into public.invite_links (workspace_id, token, role, created_by)
      values (v_ws, v_token, 'member', v_uid) returning expires_at into v_expires;
  exception when unique_violation then
    update public.invite_links set revoked_at = now() where workspace_id = v_ws and revoked_at is null;
    v_token := translate(encode(extensions.gen_random_bytes(18), 'base64'), '+/=', '-_');
    insert into public.invite_links (workspace_id, token, role, created_by)
      values (v_ws, v_token, 'member', v_uid) returning expires_at into v_expires;
  end;
  return jsonb_build_object('ok', true, 'token', v_token, 'expires_at', v_expires);
end $$;
