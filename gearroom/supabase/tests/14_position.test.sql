begin;
\set helpers_included 1
\ir _helpers.sql
select plan(24);

-- seed positions (Studio A) are visible to teammates
select tests.login_as('mateusz@studio-a.test');
select is((select position from public.profiles where id = tests.uid('piotrek@studio-a.test')), 'Operator', 'seed position visible to teammate');

-- set_position
select is((public.set_position('  Operator kamery  '))->>'ok', 'true', 'set own position ok');
select is((select position from public.profiles where id = tests.uid('mateusz@studio-a.test')), 'Operator kamery', 'trimmed and stored');
select is((public.set_position(E'\t Reżyser\n'))->>'ok', 'true', 'tab/newline trimmed ok');
select is((select position from public.profiles where id = tests.uid('mateusz@studio-a.test')), 'Reżyser', 'trimmed (regexp)');
select is((public.set_position(repeat('ż', 40)))->>'ok', 'true', '40 Polish chars ok');
select is((public.set_position(repeat('x', 41)))->>'error', 'INVALID_INPUT', '41 chars refused');
select is((public.set_position(repeat('ż', 41)))->>'error', 'INVALID_INPUT', '41 Polish chars refused');
select is((public.set_position(repeat(chr(128512), 40)))->>'ok', 'true', '40 emoji (code points) ok');
select is((public.set_position(repeat(chr(128512), 41)))->>'error', 'INVALID_INPUT', '41 emoji refused');
select is((select char_length(position) from public.profiles where id = tests.uid('mateusz@studio-a.test')), 40, 'refused write left previous value');
select is((public.set_position('   '))->>'ok', 'true', 'blank ok');
select is((select position from public.profiles where id = tests.uid('mateusz@studio-a.test')), null, 'blank clears to null');
select is((public.set_position('X'))->>'ok', 'true', 'set again');
select is((public.set_position(null))->>'ok', 'true', 'null ok');
select is((select position from public.profiles where id = tests.uid('mateusz@studio-a.test')), null, 'null clears');
select throws_ok($$update public.profiles set position = 'Hack'$$, '42501', null, 'direct UPDATE blocked');
select tests.logout();

-- only own row; other orgs see nothing
select tests.login_as('piotrek@studio-a.test');
select is((public.set_position('Montażysta'))->>'ok', 'true', 'Piotrek sets own');
select is((select position from public.profiles where id = tests.uid('albert@studio-a.test')), 'Dźwiękowiec', 'Albert unchanged by Piotrek');
select tests.logout();
select tests.login_as('ania@studio-b.test');
select is((select count(*)::int from public.profiles where position is not null and id in (tests.uid('piotrek@studio-a.test'), tests.uid('albert@studio-a.test'))), 0, 'other org does not see positions');
select tests.logout();

-- avatars
select tests.login_as('mateusz@studio-a.test');
select is((public.set_avatar('cap90'))->>'ok', 'true', 'new avatar key ok');
select is((public.set_avatar('op90'))->>'ok', 'true', 'old avatar key still ok');
select is((public.set_avatar('nope90'))->>'error', 'INVALID_INPUT', 'unknown avatar key refused');
select tests.logout();
select is(has_function_privilege('anon', 'public.set_position(text)', 'execute'), false, 'anon cannot execute set_position');

select * from finish();
rollback;
