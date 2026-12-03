-- Etap 4: Realtime through one signal row per workspace (supersedes 20261202000011).
-- Publishing the workspace tables leaked DELETE events across tenants: Realtime does not apply RLS to deletes, so a
-- client subscribing with another workspace's filter (or none) received that workspace's deleted primary keys.
-- Now only `realtime_signals` is published. Its row carries nothing but a counter, and RLS hides other workspaces'
-- rows. Rows are never deleted by clients, so no DELETE event ever leaves the database (only the workspace cascade
-- deletes one, and that event carries only the deleted workspace's own id).

create table public.realtime_signals (
  workspace_id uuid primary key references public.workspaces (id) on delete cascade,
  changed_at timestamptz not null default now(),
  seq bigint not null default 0
);
alter table public.realtime_signals enable row level security;
create policy realtime_signals_select on public.realtime_signals for select to authenticated
  using (workspace_id = public.current_workspace_id());
revoke all on public.realtime_signals from public, anon, authenticated;
grant select on public.realtime_signals to authenticated;

-- Bumps the signal of every workspace the changed row belongs to (before and after the change).
-- Deferred to commit: the signal row is the last lock a transaction takes, so it cannot be part of a deadlock cycle,
-- and a rolled-back transaction signals nothing.
create function public.realtime_signal() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_ws uuid[];
begin
  if tg_table_name = 'workspaces' then
    v_ws := array[case when tg_op = 'DELETE' then null else new.id end];
  elsif tg_table_name = 'profiles' then
    select array_agg(m.workspace_id) into v_ws from public.memberships m
      where m.user_id = case when tg_op = 'DELETE' then old.id else new.id end;
  else
    v_ws := array[case when tg_op = 'INSERT' then null else old.workspace_id end,
                  case when tg_op = 'DELETE' then null else new.workspace_id end];
  end if;
  -- Only existing workspaces: rows deleted by a workspace cascade must not re-create its signal.
  insert into public.realtime_signals (workspace_id)
    select w.id from public.workspaces w where w.id = any (v_ws)
  on conflict (workspace_id) do update
    set changed_at = now(), seq = public.realtime_signals.seq + 1;
  return null;
end $$;
revoke all on function public.realtime_signal() from public, anon, authenticated;

do $$
declare
  t text;
begin
  foreach t in array array['assets','loans','issues','fixtures','slots','rooms','activity_events',
                           'memberships','invitations','invite_links','workspaces','profiles']
  loop
    execute format(
      'create constraint trigger realtime_signal after insert or update or delete on public.%I '
      'deferrable initially deferred for each row execute function public.realtime_signal()', t);
  end loop;
end $$;

-- Publication: drop what 000011 added (idempotently), publish only the signals.
do $$
declare
  t text;
begin
  foreach t in array array['assets','loans','issues','fixtures','slots','rooms','activity_events',
                           'memberships','invitations','invite_links','profiles','workspaces']
  loop
    if exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
    ) then
      execute format('alter publication supabase_realtime drop table public.%I', t);
    end if;
  end loop;
end $$;
alter publication supabase_realtime add table public.realtime_signals;

-- REPLICA IDENTITY FULL was only for filtering DELETE events of the published tables.
alter table public.assets replica identity default;
alter table public.loans replica identity default;
alter table public.issues replica identity default;
alter table public.fixtures replica identity default;
alter table public.slots replica identity default;
alter table public.rooms replica identity default;
alter table public.activity_events replica identity default;
alter table public.memberships replica identity default;
alter table public.invitations replica identity default;
alter table public.invite_links replica identity default;

-- Existing workspaces start with a signal row (new ones get it from their insert trigger).
insert into public.realtime_signals (workspace_id) select id from public.workspaces on conflict do nothing;
