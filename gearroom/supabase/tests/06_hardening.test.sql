begin;
\set helpers_included 1
\ir _helpers.sql
select plan(9);

\set wsa '''11111111-1111-1111-1111-111111111111'''

-- ===== default privileges: a new function in public is not executable by clients until granted =====
create function public.tmp_probe() returns int language sql as $$ select 1 $$;
select is(has_function_privilege('anon', 'public.tmp_probe()', 'execute'), false, 'default privileges: anon cannot execute a new function');
select is(has_function_privilege('authenticated', 'public.tmp_probe()', 'execute'), false,
  'default privileges: authenticated cannot execute a new function without an explicit grant');
select is((select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'execute')), 0,
  'default privileges: anon executes nothing in public');

-- ===== create_invite_link: a concurrent admin's link (unique index conflict) is handled, not raised =====
-- One session cannot interleave two calls. A test trigger injects the "concurrent" active link right after the RPC's
-- revoking UPDATE (statement level, so it fires even when nothing was revoked), once: the RPC's insert then hits the
-- one-active-link index. The RPC must revoke that link too and insert its own instead of raising 23505.
create function tests.inject_link() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if current_setting('tests.injected', true) is distinct from '1' then
    perform set_config('tests.injected', '1', true);
    insert into public.invite_links (workspace_id, token, role, created_by)
      values ('11111111-1111-1111-1111-111111111111', 'concurrent-token', 'member', tests.uid('ania@studio-b.test'));
  end if;
  return null;
end $$;
create trigger inject_link after update on public.invite_links for each statement execute function tests.inject_link();

select tests.login_as('mateusz@studio-a.test');
select lives_ok($$ select public.create_invite_link() $$, 'invite race: no raw unique_violation');
select tests.logout();
select is((select count(*)::int from invite_links where workspace_id = :wsa and revoked_at is null), 1, 'invite race: exactly one active link');
select isnt((select token from invite_links where workspace_id = :wsa and revoked_at is null), 'concurrent-token',
  'invite race: the caller''s new link is the active one');
select is((select revoked_at is not null from invite_links where token = 'concurrent-token'), true, 'invite race: the concurrent link is revoked');
drop trigger inject_link on public.invite_links;

-- the returned token is the active link
select tests.login_as('mateusz@studio-a.test');
select public.create_invite_link()->>'token' as tok \gset
select tests.logout();
select is((select token from invite_links where workspace_id = :wsa and revoked_at is null), :'tok', 'invite link: returned token is active');
select is((select count(*)::int from invite_links where workspace_id = :wsa and revoked_at is null), 1, 'invite link: one active link');

select * from finish();
rollback;
