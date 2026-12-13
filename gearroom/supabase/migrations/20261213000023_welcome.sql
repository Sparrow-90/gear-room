-- Private welcome flag per membership: the one-time welcome dialog shows while memberships.welcomed_at is null.
-- The flag belongs to the membership, not the profile: joining another studio (or creating one) shows the welcome again.
-- Teammates must not see it: authenticated loses table-level SELECT on memberships and gets column-level SELECT on
-- every column except welcomed_at. Reading and setting happen only through the two RPCs below, for auth.uid() only.
-- Returns: my_welcome_state() -> {ok:true, welcomed:boolean} | {ok:false, error:'NOT_MEMBER'};
--          mark_welcomed()    -> {ok:true} | {ok:false, error:'NOT_MEMBER'}.

-- 1. Column; existing memberships count as welcomed (people without a studio have no row and see it after joining).
alter table public.memberships add column welcomed_at timestamptz null;
update public.memberships set welcomed_at = now();

-- 2. Column-level SELECT: welcomed_at is not readable by clients (select * now fails with 42501 for authenticated).
--    No write grants exist on memberships (schema migration); this keeps it that way.
revoke select on public.memberships from authenticated, anon;
grant select (user_id, workspace_id, role, created_at) on public.memberships to authenticated;

-- 3. RPCs.
create function public.my_welcome_state() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_welcomed_at timestamptz;
begin
  select m.welcomed_at into v_welcomed_at from public.memberships m where m.user_id = auth.uid();
  if not found then
    return jsonb_build_object('ok', false, 'error', 'NOT_MEMBER');
  end if;
  return jsonb_build_object('ok', true, 'welcomed', v_welcomed_at is not null);
end $$;

-- Idempotent: only a null flag is set, so a repeat call keeps the first timestamp and touches no row
-- (no second realtime signal for the studio).
create function public.mark_welcomed() returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.memberships where user_id = auth.uid()) then
    return jsonb_build_object('ok', false, 'error', 'NOT_MEMBER');
  end if;
  update public.memberships set welcomed_at = now() where user_id = auth.uid() and welcomed_at is null;
  return jsonb_build_object('ok', true);
end $$;

revoke all on function public.my_welcome_state(), public.mark_welcomed() from public, anon;
grant execute on function public.my_welcome_state(), public.mark_welcomed() to authenticated;
