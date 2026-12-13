-- Local development seed. Test accounts, password for all: gearroom-dev.
-- Three organisations (Studio A, Studio B, Bartek) plus Zosia without an organisation.

insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change, email_change_token_new, email_change_token_current,
  phone_change, phone_change_token, reauthentication_token
)
select '00000000-0000-0000-0000-000000000000', u.id::uuid, 'authenticated', 'authenticated', u.email,
       extensions.crypt('gearroom-dev', extensions.gen_salt('bf')), now(),
       '{"provider": "email", "providers": ["email"]}', jsonb_build_object('name', u.name), now(), now(),
       '', '', '', '', '', '', '', ''
from (values
  ('a0000000-0000-0000-0000-000000000001', 'mateusz@studio-a.test', 'Mateusz'),
  ('a0000000-0000-0000-0000-000000000002', 'piotrek@studio-a.test', 'Piotrek'),
  ('a0000000-0000-0000-0000-000000000003', 'albert@studio-a.test', 'Albert'),
  ('b0000000-0000-0000-0000-000000000001', 'ania@studio-b.test', 'Ania'),
  ('b0000000-0000-0000-0000-000000000002', 'ola@studio-b.test', 'Ola'),
  ('c0000000-0000-0000-0000-000000000001', 'bartek@bartek.test', 'Bartek'),
  ('d0000000-0000-0000-0000-000000000001', 'zosia@nowa.test', 'Zosia')
) as u(id, email, name);

insert into auth.identities (id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at)
select gen_random_uuid(), id, id::text, 'email',
       jsonb_build_object('sub', id::text, 'email', email, 'email_verified', true), now(), now(), now()
from auth.users;

insert into public.workspaces (id, name, next_asset_number) values
  ('11111111-1111-1111-1111-111111111111', 'Studio A', 4),
  ('22222222-2222-2222-2222-222222222222', 'Studio B', 3),
  ('33333333-3333-3333-3333-333333333333', 'Bartek', 2);

insert into public.memberships (user_id, workspace_id, role) values
  ('a0000000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'admin'),
  ('a0000000-0000-0000-0000-000000000002', '11111111-1111-1111-1111-111111111111', 'member'),
  ('a0000000-0000-0000-0000-000000000003', '11111111-1111-1111-1111-111111111111', 'member'),
  ('b0000000-0000-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222', 'admin'),
  ('b0000000-0000-0000-0000-000000000002', '22222222-2222-2222-2222-222222222222', 'member'),
  ('c0000000-0000-0000-0000-000000000001', '33333333-3333-3333-3333-333333333333', 'admin');

-- Positions (Stanowisko) for Studio A, so the team form has suggestions to show.
update public.profiles set position = 'Operator' where email = 'piotrek@studio-a.test';
update public.profiles set position = 'Dźwiękowiec' where email = 'albert@studio-a.test';

-- Each room already has fixture F-A, so the next prefix is B (Studio B also has the stand box F-B, so C).
insert into public.rooms (workspace_id, name, layout_version, next_fixture_prefix) values
  ('11111111-1111-1111-1111-111111111111', 'Pokój', 1, 'B'),
  ('22222222-2222-2222-2222-222222222222', 'Pokój', 1, 'C'),
  ('33333333-3333-3333-3333-333333333333', 'Pokój', 1, 'B');

-- Fixture types as in FIXTURE_TYPES (fixtureTypes.ts).
insert into public.fixtures (workspace_id, id, type, prefix, label, x, z, rotation) values
  ('11111111-1111-1111-1111-111111111111', 'F-A', 'shelf',   'A', 'REGAŁ A', -1,   -2.75, 0),
  ('22222222-2222-2222-2222-222222222222', 'F-A', 'cabinet', 'A', 'SZAFA A', -0.5, -2.75, 0),
  ('22222222-2222-2222-2222-222222222222', 'F-B', 'stand_box', 'B', 'BOX B', 3.5, 2.75, 0),
  ('33333333-3333-3333-3333-333333333333', 'F-A', 'table',   'A', 'STÓŁ A',  0.25, -2.5,  0);

-- Slots: `${prefix}-${level}-${index}`, label `${prefix}·${level}·${index}`.
insert into public.slots (workspace_id, id, fixture_id, label, level, slot_index)
select f.workspace_id, f.prefix || '-' || l || '-' || i, f.id, f.prefix || '·' || l || '·' || i, l, i
from public.fixtures f
join (values ('shelf', 3, 3), ('cabinet', 4, 2), ('table', 1, 3), ('case', 1, 2), ('stand_box', 2, 4)) as t(type, levels, per_level)
  on t.type = f.type
cross join lateral generate_series(1, t.levels) as l
cross join lateral generate_series(1, t.per_level) as i;

insert into public.assets (id, workspace_id, asset_code, name, category, home_slot_id, last_slot_id) values
  ('aaaaaaaa-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'GR-0001', 'Sony FX3', 'camera', 'A-2-1', 'A-2-1'),
  ('aaaaaaaa-0000-0000-0000-000000000002', '11111111-1111-1111-1111-111111111111', 'GR-0002', 'Sony FE 24-70 GM II', 'lens', 'A-2-2', 'A-2-2'),
  ('aaaaaaaa-0000-0000-0000-000000000003', '11111111-1111-1111-1111-111111111111', 'GR-0003', 'Rode NTG5', 'microphone', 'A-1-3', 'A-1-3'),
  ('bbbbbbbb-0000-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222', 'GR-0001', 'Rode Wireless GO II', 'wireless', 'A-1-1', 'A-1-1'),
  ('bbbbbbbb-0000-0000-0000-000000000002', '22222222-2222-2222-2222-222222222222', 'GR-0002', 'Manfrotto 055', 'tripod', 'B-1-1', 'B-1-1'),
  ('cccccccc-0000-0000-0000-000000000001', '33333333-3333-3333-3333-333333333333', 'GR-0001', 'Aputure 300d', 'light', 'A-1-1', 'A-1-1');

-- Seeded people have already seen the welcome (new memberships start with welcomed_at null).
update public.memberships set welcomed_at = now();
