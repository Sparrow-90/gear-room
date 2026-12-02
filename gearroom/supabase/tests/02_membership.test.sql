begin;
\set helpers_included 1
\ir _helpers.sql
select plan(80);

create temp table kv (k text primary key, v text);
grant all on kv to authenticated;

-- Extra accounts without an organisation (rolled back with the transaction).
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change, email_change_token_new, email_change_token_current,
  phone_change, phone_change_token, reauthentication_token)
select '00000000-0000-0000-0000-000000000000', gen_random_uuid(), 'authenticated', 'authenticated', e,
  'x', now(), '{}', '{}', now(), now(), '', '', '', '', '', '', '', ''
from unnest(array['owner@nowa.test', 'link1@nowa.test', 'exp@nowa.test']) as e;

-- create_workspace
select tests.login_as('owner@nowa.test');
select is((public.create_workspace('  '))->>'error', 'EMPTY_NAME', 'empty name');
select is((public.create_workspace(repeat('x', 81)))->>'error', 'INVALID_INPUT', 'name too long');
select is((public.create_workspace('Studio Z'))->>'ok', 'true', 'create_workspace ok');
select is((select count(*)::int from workspaces where name = 'Studio Z'), 1, 'owner sees own workspace');
select is((select count(*)::int from rooms where grid_width = 8 and grid_depth = 6), 1, 'room 8x6 created');
select is(public.is_admin(), true, 'creator is admin');
select is((public.create_workspace('Drugie'))->>'error', 'ALREADY_MEMBER', 'second workspace refused');
select tests.logout();
select tests.login_as('ania@studio-b.test');
select is((public.create_workspace('Trzecie'))->>'error', 'ALREADY_MEMBER', 'existing member cannot create');
select tests.logout();

-- create_invitation
select tests.login_as('mateusz@studio-a.test');
select is((public.create_invitation('nowy@x.test', 'member'))->>'ok', 'true', 'Mateusz invites nowy@x.test');
select is((public.create_invitation('NOWY@x.test ', 'member'))->>'error', 'ALREADY_INVITED', 'duplicate invite (case-insensitive)');
select is((public.create_invitation('piotrek@studio-a.test', 'member'))->>'error', 'ALREADY_MEMBER', 'invite of own member');
select is((public.create_invitation('bad', 'member'))->>'error', 'INVALID_INPUT', 'bad email');
select is((public.create_invitation('ok@x.test', 'owner'))->>'error', 'INVALID_INPUT', 'bad role');
select is((public.create_invitation('ania@studio-b.test', 'member'))->>'ok', 'true', 'invite of person from other org looks ok');
select is((public.create_invitation('zosia@nowa.test', 'member'))->>'ok', 'true', 'invite Zosia');
select is((public.create_invitation('exp@nowa.test', 'member'))->>'ok', 'true', 'invite exp');
select is((select count(*)::int from invitations), 4, 'admin sees invitations');
select tests.logout();
insert into kv select 'inv_' || split_part(email, '@', 1), id::text from public.invitations;

select tests.login_as('ola@studio-b.test');
select is((public.create_invitation('x@x.test', 'member'))->>'error', 'NOT_ADMIN', 'Ola not admin');
select tests.logout();
select tests.login_as('piotrek@studio-a.test');
select is((public.create_invitation('x@x.test', 'member'))->>'error', 'NOT_ADMIN', 'Piotrek not admin');
select is((public.revoke_invitation(gen_random_uuid()))->>'error', 'NOT_ADMIN', 'member cannot revoke');
select is((select count(*)::int from invitations), 0, 'member sees no invitations');
select tests.logout();
select tests.login_as('zosia@nowa.test');
select is((public.create_invitation('x@x.test', 'member'))->>'error', 'NOT_MEMBER', 'no org: NOT_MEMBER');
select tests.logout();

-- Ania (already in B) accepts the invite from A
select tests.login_as('ania@studio-b.test');
select is(jsonb_array_length(public.pending_invitations()->'invitations'), 1, 'Ania sees her pending invitation');
select is((public.accept_invitation((public.pending_invitations()->'invitations'->0->>'id')::uuid))->>'error', 'ALREADY_MEMBER', 'Ania accept -> ALREADY_MEMBER');
select is(public.current_workspace_id(), '22222222-2222-2222-2222-222222222222'::uuid, 'Ania unchanged');
select is((select count(*)::int from invitations), 0, 'Ania sees no invitations of A');
select is((select count(*)::int from invite_links), 0, 'Ania sees no invite links of A');
select tests.logout();

-- Zosia / Ola
select tests.login_as('ola@studio-b.test');
select is(jsonb_array_length(public.pending_invitations()->'invitations'), 0, 'Ola sees no invitation');
select tests.logout();
select tests.login_as('zosia@nowa.test');
select is(public.pending_invitations()->'invitations'->0->>'workspace_name', 'Studio A', 'Zosia sees invite with workspace name');
select is(public.pending_invitations()->'invitations'->0->>'role', 'member', 'invite role');
select tests.logout();
select tests.login_as('ola@studio-b.test');
select is((public.accept_invitation((select v from kv where k = 'inv_zosia')::uuid))->>'error', 'INVITE_INVALID', 'Ola cannot accept Zosia invite');
select tests.logout();
select tests.login_as('zosia@nowa.test');
select is((public.accept_invitation((public.pending_invitations()->'invitations'->0->>'id')::uuid))->>'ok', 'true', 'Zosia accepts');
select is((select count(*)::int from assets), 3, 'Zosia now sees Studio A assets');
select is((public.accept_invitation(gen_random_uuid()))->>'error', 'INVITE_INVALID', 'unknown invite by member');
select tests.logout();
select tests.login_as('link1@nowa.test');
select is((public.accept_invitation(gen_random_uuid()))->>'error', 'INVITE_INVALID', 'unknown invite');
select tests.logout();

-- unconfirmed account with the invited email cannot hijack the invitation
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change, email_change_token_new, email_change_token_current,
  phone_change, phone_change_token, reauthentication_token)
values ('00000000-0000-0000-0000-000000000000', gen_random_uuid(), 'authenticated', 'authenticated', 'unc@nowa.test',
  'x', null, '{}', '{}', now(), now(), '', '', '', '', '', '', '', '');
select tests.login_as('mateusz@studio-a.test');
select is((public.create_invitation('unc@nowa.test', 'member'))->>'ok', 'true', 'invite unconfirmed address');
select tests.logout();
insert into kv select 'inv_unc', id::text from public.invitations where email = 'unc@nowa.test';
select tests.login_as('unc@nowa.test');
select is(jsonb_array_length(public.pending_invitations()->'invitations'), 0, 'unconfirmed: no invitations listed');
select is((public.accept_invitation((select v from kv where k = 'inv_unc')::uuid))->>'error', 'INVITE_INVALID', 'unconfirmed: cannot accept');
select is(public.current_workspace_id(), null, 'unconfirmed: no workspace');
select tests.logout();
update auth.users set email_confirmed_at = now() where email = 'unc@nowa.test';
select tests.login_as('unc@nowa.test');
select is(jsonb_array_length(public.pending_invitations()->'invitations'), 1, 'confirmed: invitation listed');
select is((public.accept_invitation((select v from kv where k = 'inv_unc')::uuid))->>'ok', 'true', 'confirmed: can accept');
select tests.logout();

-- expired / revoked invitation
update public.invitations set expires_at = now() - interval '1 day' where email = 'exp@nowa.test';
select tests.login_as('exp@nowa.test');
select is(jsonb_array_length(public.pending_invitations()->'invitations'), 0, 'expired invite not listed');
select is((public.accept_invitation((select v from kv where k = 'inv_exp')::uuid))->>'error', 'INVITE_INVALID', 'expired invite');
select tests.logout();
select tests.login_as('mateusz@studio-a.test');
select is((public.create_invitation('exp@nowa.test', 'member'))->>'ok', 'true', 're-invite after expiry');
select tests.logout();
insert into kv select 'inv2_exp', id::text from public.invitations where email = 'exp@nowa.test' and status = 'pending';
select tests.login_as('mateusz@studio-a.test');
select is((public.revoke_invitation((select v from kv where k = 'inv2_exp')::uuid))->>'ok', 'true', 'revoke invitation');
select tests.logout();
select tests.login_as('ania@studio-b.test');
select is((public.revoke_invitation((select v from kv where k = 'inv2_exp')::uuid))->>'error', 'INVITE_INVALID', 'foreign invitation id');
select tests.logout();
select tests.login_as('exp@nowa.test');
select is((public.accept_invitation((select v from kv where k = 'inv2_exp')::uuid))->>'error', 'INVITE_INVALID', 'revoked invite');
select tests.logout();

-- invite link
select tests.login_as('piotrek@studio-a.test');
select is((public.create_invite_link())->>'error', 'NOT_ADMIN', 'member cannot create link');
select is((public.revoke_invite_link())->>'error', 'NOT_ADMIN', 'member cannot revoke link');
select tests.logout();
select tests.login_as('mateusz@studio-a.test');
insert into kv select 'old', public.create_invite_link()->>'token';
select is(length((select v from kv where k = 'old')) >= 24, true, 'token length');
select is((select v from kv where k = 'old') ~ '^[A-Za-z0-9_-]+$', true, 'token is base64url');
insert into kv select 'new', public.create_invite_link()->>'token';
select is((select count(*)::int from invite_links where revoked_at is null), 1, 'one active link');
select tests.logout();
select tests.login_as('link1@nowa.test');
select is((public.join_with_code((select v from kv where k = 'old')))->>'error', 'INVITE_INVALID', 'old link invalid');
select is((public.join_with_code('nonsense'))->>'error', 'INVITE_INVALID', 'unknown token');
select tests.logout();
select tests.login_as('ania@studio-b.test');
select is((public.join_with_code((select v from kv where k = 'new')))->>'error', 'ALREADY_MEMBER', 'Ania with link -> ALREADY_MEMBER');
select tests.logout();
select tests.login_as('link1@nowa.test');
select is((public.join_with_code((select v from kv where k = 'new')))->>'ok', 'true', 'join with link');
select is((select count(*)::int from assets), 3, 'link joiner sees A');
select tests.logout();
select tests.login_as('mateusz@studio-a.test');
select is((select role from memberships where user_id = tests.uid('link1@nowa.test')), 'member', 'link gives member');
select is((public.revoke_invite_link())->>'ok', 'true', 'revoke link');
select tests.logout();
update public.invite_links set revoked_at = null, expires_at = now() - interval '1 day' where token = (select v from kv where k = 'new');
select tests.login_as('exp@nowa.test');
select is((public.join_with_code((select v from kv where k = 'new')))->>'error', 'INVITE_INVALID', 'expired link');
select tests.logout();
select throws_ok($$insert into public.invite_links (workspace_id, token, created_by)
  values ('11111111-1111-1111-1111-111111111111', 'a', tests.uid('mateusz@studio-a.test')),
         ('11111111-1111-1111-1111-111111111111', 'b', tests.uid('mateusz@studio-a.test'))$$,
  '23505', null, 'schema allows one active link per workspace');

-- removing members
insert into public.loans (workspace_id, asset_id, borrower_id)
  values ('11111111-1111-1111-1111-111111111111', 'aaaaaaaa-0000-0000-0000-000000000001', tests.uid('piotrek@studio-a.test'));
select tests.login_as('piotrek@studio-a.test');
select is((public.remove_member(tests.uid('albert@studio-a.test')))->>'error', 'NOT_ADMIN', 'member cannot remove');
select tests.logout();
select tests.login_as('mateusz@studio-a.test');
select is((public.remove_member(tests.uid('piotrek@studio-a.test')))->>'error', 'HAS_LOANS', 'member with loan');
select is((public.remove_member(tests.uid('ania@studio-b.test')))->>'error', 'MEMBER_GONE', 'foreign person: MEMBER_GONE (reveals nothing)');
select is((public.remove_member(tests.uid('albert@studio-a.test')))->>'ok', 'true', 'remove Albert');
select is((public.remove_member(tests.uid('albert@studio-a.test')))->>'error', 'MEMBER_GONE', 'removed again: MEMBER_GONE');
select is((public.set_member_role(tests.uid('albert@studio-a.test'), 'admin'))->>'error', 'MEMBER_GONE', 'role of removed person: MEMBER_GONE');
select is((public.set_member_role('00000000-0000-0000-0000-00000000dead', 'admin'))->>'error', 'MEMBER_GONE', 'unknown user: MEMBER_GONE');
select is((public.remove_member('00000000-0000-0000-0000-00000000dead'))->>'error', 'MEMBER_GONE', 'remove unknown user: MEMBER_GONE');
select tests.logout();
select tests.login_as('albert@studio-a.test');
select is((select count(*)::int from assets), 0, 'Albert sees no assets');
select is((select count(*)::int from memberships), 0, 'Albert sees no memberships');
select is(public.current_workspace_id(), null, 'Albert has no workspace');
select tests.logout();

-- roles
select tests.login_as('mateusz@studio-a.test');
select is((public.set_member_role(tests.uid('mateusz@studio-a.test'), 'member'))->>'error', 'LAST_ADMIN', 'demote last admin');
select is((public.remove_member(tests.uid('mateusz@studio-a.test')))->>'error', 'LAST_ADMIN', 'remove last admin');
select is((public.set_member_role(tests.uid('piotrek@studio-a.test'), 'boss'))->>'error', 'INVALID_INPUT', 'bad role');
select is((public.set_member_role(tests.uid('piotrek@studio-a.test'), 'admin'))->>'ok', 'true', 'promote Piotrek');
select is((public.set_member_role(tests.uid('mateusz@studio-a.test'), 'member'))->>'ok', 'true', 'demote self');
select tests.logout();
select tests.login_as('ania@studio-b.test');
select is((public.set_member_role(tests.uid('piotrek@studio-a.test'), 'member'))->>'error', 'MEMBER_GONE', 'foreign person: MEMBER_GONE (reveals nothing)');
select tests.logout();
select tests.login_as('albert@studio-a.test');
select is((public.set_member_role(tests.uid('mateusz@studio-a.test'), 'admin'))->>'error', 'NOT_MEMBER', 'removed user: NOT_MEMBER');
select is((public.create_invite_link())->>'error', 'NOT_MEMBER', 'removed user cannot make link');
select tests.logout();

select * from finish();
rollback;
