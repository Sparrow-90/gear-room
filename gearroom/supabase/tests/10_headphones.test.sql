begin;
\set helpers_included 1
\ir _helpers.sql
select plan(8);

create function tests.op(n int) returns uuid language sql immutable as
  $$ select ('00000000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid $$;
grant execute on function tests.op(int) to authenticated;

\set a1 '''aaaaaaaa-0000-0000-0000-000000000001'''
\set wsa '''11111111-1111-1111-1111-111111111111'''

-- admin tworzy sprzęt headphones
savepoint s;
select tests.login_as('mateusz@studio-a.test');
select is((public.create_asset('Sony MDR-7506', 'headphones', null, 'A-3-1', tests.op(1)))->>'ok', 'true', 'create: headphones ok');
select tests.logout();
select is((select category from assets where workspace_id = :wsa and asset_code = 'GR-0004'), 'headphones', 'create: category stored');
rollback to savepoint s;

-- zmiana kategorii istniejącego sprzętu na headphones
savepoint s;
select tests.login_as('mateusz@studio-a.test');
select is((public.update_asset(:a1, '{"category":"headphones"}'::jsonb, tests.op(1)))->>'ok', 'true', 'update: category to headphones ok');
select tests.logout();
select is((select category from assets where id = :a1), 'headphones', 'update: category stored');
rollback to savepoint s;

-- nieznana kategoria → INVALID_INPUT (create i update)
savepoint s;
select tests.login_as('mateusz@studio-a.test');
select is((public.create_asset('X', 'headset', null, 'A-3-1', tests.op(1)))->>'error', 'INVALID_INPUT', 'create: unknown category');
select is((public.update_asset(:a1, '{"category":"headset"}'::jsonb, tests.op(2)))->>'error', 'INVALID_INPUT', 'update: unknown category');
select tests.logout();
rollback to savepoint s;

-- ograniczenie tabeli akceptuje headphones, odrzuca nieznane
select throws_ok(format($q$update public.assets set category = 'headset' where id = %L$q$, 'aaaaaaaa-0000-0000-0000-000000000001'),
  '23514', null, 'table check rejects unknown category');
-- seed nietknięty
select is((select category from assets where id = :a1), 'camera', 'seed asset untouched');

select * from finish();
rollback;
