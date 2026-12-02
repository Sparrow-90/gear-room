begin;
\set helpers_included 1
\ir _helpers.sql
select plan(27);

-- set_avatar
select tests.login_as('mateusz@studio-a.test');
select is((public.set_avatar('op90'))->>'ok', 'true', 'set_avatar op90 ok');
select is((select avatar_key from public.profiles where id = tests.uid('mateusz@studio-a.test')), 'op90', 'avatar_key stored');
select is((public.set_avatar('x'))->>'error', 'INVALID_INPUT', 'unknown key refused');
select is((public.set_avatar('../x'))->>'error', 'INVALID_INPUT', 'path-like key refused');
select is((select avatar_key from public.profiles where id = tests.uid('mateusz@studio-a.test')), 'op90', 'avatar unchanged after refusals');
select throws_ok($$update public.profiles set avatar_key = 'dir90'$$, '42501', null, 'direct UPDATE of profiles blocked');
select tests.logout();

-- visibility via existing RLS
select tests.login_as('piotrek@studio-a.test');
select is((select avatar_key from public.profiles where id = tests.uid('mateusz@studio-a.test')), 'op90', 'teammate sees avatar_key');
select is((public.set_avatar('dir90'))->>'ok', 'true', 'Piotrek sets own avatar');
select is((select avatar_key from public.profiles where id = tests.uid('mateusz@studio-a.test')), 'op90', 'Piotrek did not change Mateusz');
select tests.logout();
select tests.login_as('ania@studio-b.test');
select is((select count(*)::int from public.profiles where id = tests.uid('mateusz@studio-a.test')), 0, 'other org does not see Mateusz profile');
select tests.logout();

-- clearing
select tests.login_as('mateusz@studio-a.test');
select is((public.set_avatar(null))->>'ok', 'true', 'set_avatar(null) ok');
select is((select avatar_key from public.profiles where id = tests.uid('mateusz@studio-a.test')), null, 'avatar cleared');

-- update_profile
select is((public.update_profile('  '))->>'error', 'EMPTY_NAME', 'blank name');
select is((public.update_profile(repeat('x', 61)))->>'error', 'INVALID_INPUT', '61 chars refused');
select is((public.update_profile('  Mateusz W.  '))->>'ok', 'true', 'update_profile ok');
select is((select display_name from public.profiles where id = tests.uid('mateusz@studio-a.test')), 'Mateusz W.', 'name trimmed');
select is((public.update_profile(E'\t'))->>'error', 'EMPTY_NAME', 'tab-only name');
select is((public.update_profile(E'\n'))->>'error', 'EMPTY_NAME', 'newline-only name');
select is((public.update_profile(null))->>'error', 'EMPTY_NAME', 'null name');
select is((public.update_profile(repeat('x', 60)))->>'ok', 'true', '60 chars ok');
select is((public.update_profile(repeat('ż', 60)))->>'ok', 'true', '60 multibyte chars ok');
select is((public.update_profile(E'\t Mateusz W.\n'))->>'ok', 'true', 'tab/newline trimmed ok');
select is((select display_name from public.profiles where id = tests.uid('mateusz@studio-a.test')), 'Mateusz W.', 'name trimmed (regexp)');
select tests.logout();

select tests.login_as('piotrek@studio-a.test');
select is((select avatar_key from public.profiles where id = tests.uid('piotrek@studio-a.test')), 'dir90', 'Piotrek own avatar stored');
select tests.logout();
select is(has_function_privilege('authenticated', 'public.set_avatar(text)', 'execute')
      and has_function_privilege('authenticated', 'public.update_profile(text)', 'execute'), true, 'authenticated can execute profile RPCs');
-- privileges and constraint (anon check and bad key as postgres)
select is(has_function_privilege('anon', 'public.set_avatar(text)', 'execute')
       or has_function_privilege('anon', 'public.update_profile(text)', 'execute'), false, 'anon cannot execute profile RPCs');
select throws_ok($$update public.profiles set avatar_key = 'bad' where email = 'mateusz@studio-a.test'$$, '23514', null, 'check constraint rejects bad key');

select * from finish();
rollback;
