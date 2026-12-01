-- Helpers for pgTAP tests. Included with \ir inside each test's transaction.
-- `supabase test db` also runs this file as a test on its own; the guard below
-- turns that standalone run into a trivial passing test.
\if :{?helpers_included}
\else
\set helpers_included 1
begin;
select plan(1);
\ir _helpers.sql
select has_function('tests', 'login_as', array['text'], 'helpers installed');
select * from finish();
rollback;
\quit
\endif
create schema if not exists tests;
grant usage on schema tests to authenticated, anon;

create or replace function tests.uid(p_email text) returns uuid
language sql stable security definer set search_path = '' as $$
  select id from auth.users where email = p_email
$$;
grant execute on function tests.uid(text) to authenticated, anon;

create or replace function tests.login_as(p_email text) returns void
language plpgsql as $$
declare v_id uuid := tests.uid(p_email);
begin
  perform set_config('request.jwt.claims', json_build_object(
    'sub', v_id, 'email', p_email, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', v_id::text, true);
  set local role authenticated;
end $$;

create or replace function tests.logout() returns void
language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims', '', true);
  perform set_config('request.jwt.claim.sub', '', true);
end $$;
grant execute on function tests.login_as(text), tests.logout() to authenticated, anon;
