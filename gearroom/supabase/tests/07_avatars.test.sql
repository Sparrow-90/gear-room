begin;
\set helpers_included 1
\ir _helpers.sql
select plan(36);

\set mat '''a0000000-0000-0000-0000-000000000001'''
\set pio '''a0000000-0000-0000-0000-000000000002'''

-- ===== bucket =====
select is((select public from storage.buckets where id = 'avatars'), false, 'bucket: avatars exists and is private');
select is((select file_size_limit from storage.buckets where id = 'avatars'), 1048576::bigint, 'bucket: 1 MB limit');
select is((select allowed_mime_types from storage.buckets where id = 'avatars'),
  array['image/webp', 'image/jpeg', 'image/png'], 'bucket: webp, jpeg, png only');

-- ===== uploads: only into the caller's own folder =====
select tests.login_as('mateusz@studio-a.test');
select lives_ok($$ insert into storage.objects (bucket_id, name, owner)
  values ('avatars', 'a0000000-0000-0000-0000-000000000001/a.webp', auth.uid()) $$,
  'upload: Mateusz into own folder');
select throws_ok($$ insert into storage.objects (bucket_id, name, owner)
  values ('avatars', 'a0000000-0000-0000-0000-000000000002/a.webp', auth.uid()) $$,
  '42501', null, 'upload: Mateusz cannot write into Piotrek''s folder');
select throws_ok($$ insert into storage.objects (bucket_id, name, owner)
  values ('avatars', 'a.webp', auth.uid()) $$,
  '42501', null, 'upload: no folder is refused');
select is((select count(*)::int from storage.objects where bucket_id = 'avatars'), 1, 'read: owner sees own object');
select tests.logout();

select tests.login_as('ania@studio-b.test');
select throws_ok($$ insert into storage.objects (bucket_id, name, owner)
  values ('avatars', 'a0000000-0000-0000-0000-000000000001/b.webp', auth.uid()) $$,
  '42501', null, 'upload: Ania cannot write into Mateusz''s folder');
select is((select count(*)::int from storage.objects where bucket_id = 'avatars'), 0,
  'read: Ania (other organisation) does not see Mateusz''s object');
-- update cannot touch (or move into) a foreign folder
update storage.objects set name = 'b0000000-0000-0000-0000-000000000001/x.webp'
  where name = 'a0000000-0000-0000-0000-000000000001/a.webp';
select tests.logout();
select is((select count(*)::int from storage.objects where name = 'a0000000-0000-0000-0000-000000000001/a.webp'), 1,
  'update: Ania cannot rename Mateusz''s object');

select tests.login_as('mateusz@studio-a.test');
select throws_ok($$ update storage.objects set name = 'a0000000-0000-0000-0000-000000000002/a.webp'
  where name = 'a0000000-0000-0000-0000-000000000001/a.webp' $$,
  '42501', null, 'update: Mateusz cannot move his object into Piotrek''s folder');
select tests.logout();

-- object in a non-uuid folder must not break reads for anyone
insert into storage.objects (bucket_id, name) values ('avatars', 'not-a-uuid/x.webp');

select tests.login_as('piotrek@studio-a.test');
select is((select count(*)::int from storage.objects
  where bucket_id = 'avatars' and name = 'a0000000-0000-0000-0000-000000000001/a.webp'), 1,
  'read: Piotrek (same organisation) sees Mateusz''s object');
select is((select count(*)::int from storage.objects where bucket_id = 'avatars'), 1,
  'read: non-uuid folder is invisible and does not raise');
select tests.logout();

select tests.login_as('zosia@nowa.test');
select is((select count(*)::int from storage.objects where bucket_id = 'avatars'), 0, 'read: person without organisation sees nothing');
select tests.logout();

set local role anon;
select is((select count(*)::int from storage.objects where bucket_id = 'avatars'), 0, 'read: anon sees nothing');
select throws_ok($$ insert into storage.objects (bucket_id, name)
  values ('avatars', 'a0000000-0000-0000-0000-000000000001/anon.webp') $$,
  '42501', null, 'upload: anon refused');
reset role;

-- delete: only own folder (direct deletes need storage.allow_delete_query)
set local storage.allow_delete_query = 'true';
insert into storage.objects (bucket_id, name, owner)
  values ('avatars', 'a0000000-0000-0000-0000-000000000002/p.webp', :pio);
select tests.login_as('mateusz@studio-a.test');
delete from storage.objects where name = 'a0000000-0000-0000-0000-000000000002/p.webp';
select tests.logout();
select is((select count(*)::int from storage.objects where name = 'a0000000-0000-0000-0000-000000000002/p.webp'), 1,
  'delete: Mateusz cannot delete Piotrek''s object');
select tests.login_as('piotrek@studio-a.test');
delete from storage.objects where name = 'a0000000-0000-0000-0000-000000000002/p.webp';
select tests.logout();
select is((select count(*)::int from storage.objects where name = 'a0000000-0000-0000-0000-000000000002/p.webp'), 0,
  'delete: Piotrek deletes his own object');

-- ===== removed member loses access =====
select tests.login_as('mateusz@studio-a.test');
select is((public.remove_member(:pio))->>'ok', 'true', 'remove Piotrek');
select tests.logout();
select tests.login_as('piotrek@studio-a.test');
select is((select count(*)::int from storage.objects where bucket_id = 'avatars'), 0,
  'read: removed Piotrek no longer sees Mateusz''s object');
select tests.logout();

-- ===== set_avatar =====
select tests.login_as('mateusz@studio-a.test');
select is((public.set_avatar('a0000000-0000-0000-0000-000000000001/a.webp'))->>'ok', 'true', 'set_avatar: own path');
select is((select avatar_path from profiles where id = auth.uid()), 'a0000000-0000-0000-0000-000000000001/a.webp',
  'set_avatar: path stored');
select is((public.set_avatar('a0000000-0000-0000-0000-000000000002/a.webp'))->>'error', 'INVALID_INPUT', 'set_avatar: foreign path');
select is((public.set_avatar('a0000000-0000-0000-0000-000000000001/../x.webp'))->>'error', 'INVALID_INPUT', 'set_avatar: ..');
select is((public.set_avatar('a0000000-0000-0000-0000-000000000001/'))->>'error', 'INVALID_INPUT', 'set_avatar: no file name');
select is((public.set_avatar(null))->>'ok', 'true', 'set_avatar: null clears');
select is((select avatar_path from profiles where id = auth.uid()), null, 'set_avatar: path cleared');
select tests.logout();
select tests.login_as('ania@studio-b.test');
select is((public.set_avatar('a0000000-0000-0000-0000-000000000001/a.webp'))->>'error', 'INVALID_INPUT',
  'set_avatar: Ania cannot point at Mateusz''s photo');
select tests.logout();

-- ===== update_profile =====
select tests.login_as('mateusz@studio-a.test');
select is((public.update_profile('  '))->>'error', 'EMPTY_NAME', 'update_profile: blank');
select is((public.update_profile(null))->>'error', 'EMPTY_NAME', 'update_profile: null');
select is((public.update_profile(repeat('x', 61)))->>'error', 'INVALID_INPUT', 'update_profile: 61 chars');
select is((public.update_profile(repeat('x', 60)))->>'ok', 'true', 'update_profile: 60 chars ok');
select is((public.update_profile('  Mateusz W. '))->>'ok', 'true', 'update_profile: ok');
select is((select display_name from profiles where id = auth.uid()), 'Mateusz W.', 'update_profile: stored trimmed');
select tests.logout();

-- ===== privileges =====
select ok(not has_function_privilege('anon', 'public.set_avatar(text)', 'execute')
  and not has_function_privilege('anon', 'public.update_profile(text)', 'execute'), 'anon cannot execute profile RPCs');
select ok(has_function_privilege('authenticated', 'public.set_avatar(text)', 'execute')
  and has_function_privilege('authenticated', 'public.update_profile(text)', 'execute'), 'authenticated can execute profile RPCs');

select * from finish();
rollback;
