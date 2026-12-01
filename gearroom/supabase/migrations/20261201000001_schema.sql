-- Gear Room: schema, helper functions, RLS (read-only for clients), profile trigger.

create table public.workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  created_at timestamptz not null default now(),
  next_asset_number int not null default 1 check (next_asset_number >= 1)
);

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  display_name text not null
);

create table public.memberships (
  user_id uuid primary key references public.profiles (id) on delete cascade, -- one organisation per person
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  role text not null check (role in ('admin', 'member')),
  created_at timestamptz not null default now()
);
create index memberships_workspace_idx on public.memberships (workspace_id);

create table public.rooms (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null unique references public.workspaces (id) on delete cascade,
  name text not null,
  grid_width numeric not null default 8,
  grid_depth numeric not null default 6,
  layout_version int not null default 0,
  next_fixture_prefix text not null default 'A' check (next_fixture_prefix ~ '^[A-Z]+$')
);

create table public.fixtures (
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  id text not null,
  type text not null check (type in ('shelf', 'cabinet', 'table', 'case')),
  prefix text not null,
  label text not null,
  x numeric not null,
  z numeric not null,
  rotation int not null default 0 check (rotation in (0, 90, 180, 270)),
  primary key (workspace_id, id),
  unique (workspace_id, prefix)
);

create table public.slots (
  workspace_id uuid not null,
  id text not null,
  fixture_id text not null,
  label text not null,
  level int not null check (level >= 1),
  slot_index int not null check (slot_index >= 1),
  primary key (workspace_id, id),
  foreign key (workspace_id, fixture_id) references public.fixtures (workspace_id, id) on delete cascade
);

create table public.assets (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  asset_code text not null,
  name text not null,
  category text not null check (category in
    ('camera', 'lens', 'microphone', 'wireless', 'light', 'tripod', 'battery', 'recorder', 'accessory')),
  serial text,
  home_slot_id text,
  last_slot_id text,
  status text not null default 'AVAILABLE'
    check (status in ('AVAILABLE', 'CHECKED_OUT', 'NEEDS_ATTENTION', 'ARCHIVED')),
  version int not null default 1,
  unique (workspace_id, asset_code),
  unique (workspace_id, id),
  foreign key (workspace_id, home_slot_id) references public.slots (workspace_id, id),
  foreign key (workspace_id, last_slot_id) references public.slots (workspace_id, id),
  check (status = 'ARCHIVED' or home_slot_id is not null)
);

create table public.loans (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  asset_id uuid not null,
  borrower_id uuid not null references public.profiles (id),
  checked_out_at timestamptz not null default now(),
  returned_at timestamptz,
  return_slot_id text,
  foreign key (workspace_id, asset_id) references public.assets (workspace_id, id),
  foreign key (workspace_id, return_slot_id) references public.slots (workspace_id, id)
);
create unique index loans_one_active_per_asset on public.loans (asset_id) where returned_at is null;
create index loans_workspace_idx on public.loans (workspace_id);

create table public.issues (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  asset_id uuid not null,
  reporter_id uuid not null references public.profiles (id),
  description text not null,
  status text not null default 'OPEN' check (status in ('OPEN', 'RESOLVED')),
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  foreign key (workspace_id, asset_id) references public.assets (workspace_id, id)
);
create unique index issues_one_open_per_asset on public.issues (asset_id) where status = 'OPEN';
create index issues_workspace_idx on public.issues (workspace_id);

create table public.activity_events (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  asset_id uuid,
  actor_id uuid not null references public.profiles (id),
  action text not null check (action in
    ('CHECKOUT', 'RETURN', 'ISSUE_REPORTED', 'ISSUE_RESOLVED',
     'LAYOUT_SAVED', 'ASSET_CREATED', 'ASSET_UPDATED', 'ASSET_ARCHIVED')),
  occurred_at timestamptz not null default now(),
  operation_id text not null,
  payload jsonb,
  unique (workspace_id, operation_id),
  foreign key (workspace_id, asset_id) references public.assets (workspace_id, id)
);
create index activity_events_workspace_idx on public.activity_events (workspace_id, occurred_at desc);

create table public.invitations (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  email text not null,
  role text not null default 'member' check (role in ('admin', 'member')),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'revoked')),
  invited_by uuid not null references public.profiles (id),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days',
  accepted_at timestamptz
);
create unique index invitations_one_pending_per_email on public.invitations (workspace_id, lower(email)) where status = 'pending';

create table public.invite_links (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  token text not null unique,
  role text not null default 'member' check (role in ('admin', 'member')),
  created_by uuid not null references public.profiles (id),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '14 days',
  revoked_at timestamptz
);

-- Helper functions used by RLS policies and later RPCs.
create function public.current_workspace_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select workspace_id from public.memberships where user_id = auth.uid()
$$;

create function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.memberships where user_id = auth.uid() and role = 'admin')
$$;

revoke all on function public.current_workspace_id() from public, anon;
revoke all on function public.is_admin() from public, anon;
grant execute on function public.current_workspace_id() to authenticated;
grant execute on function public.is_admin() to authenticated;

-- Profile created for every new auth user.
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, email, display_name)
  values (new.id, new.email,
          coalesce(nullif(new.raw_user_meta_data ->> 'name', ''), split_part(new.email, '@', 1)));
  return new;
end $$;
revoke all on function public.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- RLS: enabled everywhere, read-only policies, no write policies and no write grants.
alter table public.workspaces enable row level security;
alter table public.profiles enable row level security;
alter table public.memberships enable row level security;
alter table public.rooms enable row level security;
alter table public.fixtures enable row level security;
alter table public.slots enable row level security;
alter table public.assets enable row level security;
alter table public.loans enable row level security;
alter table public.issues enable row level security;
alter table public.activity_events enable row level security;
alter table public.invitations enable row level security;
alter table public.invite_links enable row level security;

create policy workspaces_select on public.workspaces for select to authenticated
  using (id = public.current_workspace_id());
create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid()
         or id in (select m.user_id from public.memberships m where m.workspace_id = public.current_workspace_id()));
create policy memberships_select on public.memberships for select to authenticated
  using (workspace_id = public.current_workspace_id());
create policy rooms_select on public.rooms for select to authenticated
  using (workspace_id = public.current_workspace_id());
create policy fixtures_select on public.fixtures for select to authenticated
  using (workspace_id = public.current_workspace_id());
create policy slots_select on public.slots for select to authenticated
  using (workspace_id = public.current_workspace_id());
create policy assets_select on public.assets for select to authenticated
  using (workspace_id = public.current_workspace_id());
create policy loans_select on public.loans for select to authenticated
  using (workspace_id = public.current_workspace_id());
create policy issues_select on public.issues for select to authenticated
  using (workspace_id = public.current_workspace_id());
create policy activity_events_select on public.activity_events for select to authenticated
  using (workspace_id = public.current_workspace_id());
create policy invitations_select on public.invitations for select to authenticated
  using (workspace_id = public.current_workspace_id() and public.is_admin());
create policy invite_links_select on public.invite_links for select to authenticated
  using (workspace_id = public.current_workspace_id() and public.is_admin());

-- Clients get read access only; anon gets nothing.
revoke all on all tables in schema public from anon, authenticated;
grant select on all tables in schema public to authenticated;
-- Future tables in public must not be writable by default either.
alter default privileges in schema public revoke all on tables from anon, authenticated;
