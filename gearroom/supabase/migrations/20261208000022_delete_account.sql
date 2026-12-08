-- Account deletion (GDPR art. 17): public.delete_account(p_confirm).
-- History rows that point at a person become anonymous (NULL = "Usunięty użytkownik"); personal data goes.
-- One transaction, all or nothing. Called by the signed-in person for their own account only.

-- 1. Person columns of history rows: optional, set to NULL when the profile goes (auth.users -> profiles cascade).
alter table public.loans alter column borrower_id drop not null;
alter table public.loans drop constraint loans_borrower_id_fkey;
alter table public.loans add constraint loans_borrower_id_fkey
  foreign key (borrower_id) references public.profiles (id) on delete set null;
alter table public.loans drop constraint loans_note_updated_by_fkey;
alter table public.loans add constraint loans_note_updated_by_fkey
  foreign key (note_updated_by) references public.profiles (id) on delete set null;

alter table public.issues alter column reporter_id drop not null;
alter table public.issues drop constraint issues_reporter_id_fkey;
alter table public.issues add constraint issues_reporter_id_fkey
  foreign key (reporter_id) references public.profiles (id) on delete set null;

alter table public.activity_events alter column actor_id drop not null;
alter table public.activity_events drop constraint activity_events_actor_id_fkey;
alter table public.activity_events add constraint activity_events_actor_id_fkey
  foreign key (actor_id) references public.profiles (id) on delete set null;

alter table public.invitations alter column invited_by drop not null;
alter table public.invitations drop constraint invitations_invited_by_fkey;
alter table public.invitations add constraint invitations_invited_by_fkey
  foreign key (invited_by) references public.profiles (id) on delete set null;

alter table public.invite_links alter column created_by drop not null;
alter table public.invite_links drop constraint invite_links_created_by_fkey;
alter table public.invite_links add constraint invite_links_created_by_fkey
  foreign key (created_by) references public.profiles (id) on delete set null;

-- 2. The function.
create function public.delete_account(p_confirm text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_ws uuid;
  v_role text;
  v_name text;
  v_members int;
  v_admins int;
  v_email text;
  v_next uuid;
  v_confirm text := btrim(p_confirm);
begin
  if v_uid is null then return jsonb_build_object('ok', false, 'error', 'NOT_AUTHENTICATED'); end if;

  select workspace_id into v_ws from public.memberships where user_id = v_uid;
  if v_ws is not null then
    -- lock every membership of the studio in a consistent order (as set_member_role / remove_member), then re-read
    perform 1 from public.memberships where workspace_id = v_ws order by user_id for update;
    select workspace_id, role into v_ws, v_role from public.memberships where user_id = v_uid;
    -- the person may have been removed meanwhile: then they are simply a person without a studio
  end if;

  -- open loans block the deletion: the gear must be returned first
  if exists (select 1 from public.loans where borrower_id = v_uid and returned_at is null) then
    return jsonb_build_object('ok', false, 'error', 'HAS_LOANS');
  end if;

  if v_ws is not null then
    select count(*), count(*) filter (where role = 'admin') into v_members, v_admins
      from public.memberships where workspace_id = v_ws;
    select name into v_name from public.workspaces where id = v_ws;
  end if;

  if v_ws is not null and v_members = 1 then
    -- the only person: the studio goes too, confirmed by its name
    if v_confirm is distinct from btrim(v_name) then
      return jsonb_build_object('ok', false, 'error', 'CONFIRM_MISMATCH');
    end if;
  elsif v_confirm is distinct from 'USUŃ' then
    return jsonb_build_object('ok', false, 'error', 'CONFIRM_MISMATCH');
  end if;

  select email into v_email from public.profiles where id = v_uid;
  -- the e-mail is personal data: every invitation addressed to it goes (any studio, status, letter case)
  delete from public.invitations where lower(email) = lower(v_email);
  -- "on behalf of" ids inside event payloads
  update public.activity_events set payload = payload - 'onBehalfOf'
    where payload ->> 'onBehalfOf' = v_uid::text;

  if v_ws is not null and v_members = 1 then
    -- loans, issues and activity_events have no FK to workspaces (only composite FKs to assets without ON DELETE),
    -- so they go explicitly, before the workspace (whose cascade removes assets, slots, fixtures, rooms, memberships,
    -- invitations, invite links and the signal row)
    delete from public.loans where workspace_id = v_ws;
    delete from public.issues where workspace_id = v_ws;
    delete from public.activity_events where workspace_id = v_ws;
    delete from public.workspaces where id = v_ws;
    delete from auth.users where id = v_uid;
    return jsonb_build_object('ok', true, 'workspaceDeleted', true);
  end if;

  if v_ws is not null and v_role = 'admin' and v_admins = 1 then
    -- the only admin leaves, others stay: the longest-standing member takes over (tie: smallest user id)
    select user_id into v_next from public.memberships
      where workspace_id = v_ws and user_id <> v_uid
      order by created_at, user_id limit 1;
    update public.memberships set role = 'admin' where user_id = v_next;
  end if;

  delete from auth.users where id = v_uid; -- cascades to profiles and memberships; history -> NULL
  return jsonb_build_object('ok', true);
end $$;

revoke all on function public.delete_account(text) from public, anon;
grant execute on function public.delete_account(text) to authenticated;
