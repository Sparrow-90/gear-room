-- Performance (Supabase advisor `auth_rls_initplan`): `auth.uid()` in profiles_select was evaluated for every row.
-- Wrapped in a sub-select, Postgres evaluates it once per query (an InitPlan). Same rule, same visibility:
-- your own profile, plus the profiles of members of your workspace.
drop policy profiles_select on public.profiles;
create policy profiles_select on public.profiles for select to authenticated
  using (id = (select auth.uid())
         or id in (select m.user_id from public.memberships m where m.workspace_id = (select public.current_workspace_id())));
